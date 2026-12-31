import { inPeriod, inReport } from "../period";
import { useState } from "react";
import { ChartNoAxesCombined, ChevronRight, ArrowUpRight } from "lucide-react";
import { totals } from "../funnel";
import { lateAcceptance, reminders } from "../life";
import { type Ticket, type Snapshot } from "../operations";
import { amount } from "./kit";
import { isTicket } from "./Controls";
import { download } from "./Reports";
import type { Screen } from "./field";

const labels = ["Nghiên cứu", "Phân tích", "Thực hiện", "Kết quả"];
type Props = {
  snap: Snapshot;
  cid: string;
  days: number;
  go: (h: string) => void;
  pick: (t: Ticket) => void;
  campaign?: boolean;
};
export function AnalyticsB({ snap, cid, days, go, pick, campaign }: Props) {
  const [tab, select] = useState(1),
    [slice, focus] = useState("");
  const m = snap.marketing;
  if (!m) return null;
  const r = totals(snap.data, m, cid, days),
    rows = r.data.filter(isTicket);
  const first = 29 - days;
  const orders = m.sales.filter(
    (x) => inReport(x, first) && (!cid || x.campaign === cid),
  );
  const bought = new Set(orders.map((o) => o.lead));
  const buyers = new Set<string>(),
    again = new Set<string>();
  const byId = new Map(rows.map((t) => [t.id, t]));
  for (const order of orders) {
    const key = byId.get(order.lead)?.contactId;
    if (key) {
      if (buyers.has(key)) again.add(key);
      buyers.add(key);
    }
  }
  const valid = rows.filter(
    (t) => !!t.interest && !!(t.intake?.email || t.intake?.phone),
  );
  const todo = rows.filter((t) => t.late || reminders(t, snap.now).length);
  const posts = m.posts.filter(
    (x) =>
      (!cid || x.campaign === cid) &&
      x.status === "Đã đăng thử" &&
      inPeriod(x.due, first),
  );
  const group = (by: (x: Ticket) => string) => {
    const result = new Map<string, Ticket[]>();
    for (const t of rows) {
      const key = by(t) || "Chưa rõ";
      const bucket = result.get(key) ?? [];
      bucket.push(t);
      result.set(key, bucket);
    }
    return [...result.entries()].sort((a, b) => b[1].length - a[1].length);
  };
  const interests = group((t) => t.interest),
    regions = group((t) => t.region),
    sources = group((t) => t.source);
  const percent = (n: number, d: number) =>
    d ? amount((100 * n) / d) + "%" : "—";
  type Metric = [string, string | number, Ticket[] | string];
  const metrics: Metric[][] = [
    [
      ["Nhu cầu", rows.length, rows],
      ["Sản phẩm quan tâm", interests.length, rows],
      ["Khu vực", regions.length, rows],
      ["Nguồn khách", sources.length, rows],
    ],
    [
      ["Lượt tiếp cận", amount(r.reach), "channels"],
      ["Lead đủ liên hệ", valid.length, valid],
      [
        "Chi phí / Lead",
        valid.length ? amount(Math.round(r.cost / valid.length)) + " đ" : "—",
        "cost",
      ],
      [
        "Tỷ lệ bàn giao",
        percent(r.handed, r.data.length),
        rows.filter((t) => t.stage >= 4),
      ],
    ],
    [
      ["Bài đã đăng thử", posts.length, "publish"],
      [
        "Chiến dịch có bài đăng",
        new Set(posts.map((x) => x.campaign)).size,
        "campaign",
      ],
      ["Cần xử lý", todo.length, todo],
      ["Quá hạn", r.late, rows.filter((t) => t.late)],
    ],
    [
      ["Đơn hàng", r.orders, rows.filter((t) => bought.has(t.id))],
      ["Doanh số", amount(r.revenue) + " đ", "reports"],
      [
        "Tỷ lệ tái mua",
        percent(again.size, buyers.size),
        rows.filter((t) => again.has(t.contactId)),
      ],
      ["ROI theo doanh số", percent(r.revenue - r.cost, r.cost), "reports"],
    ],
  ];
  const read = (name: string) =>
    metrics[tab].find(([label]) => label === name)?.[2];
  const left = [interests, sources, regions, group((t) => t.brand)][tab];
  const right =
    tab === 3
      ? group(
          (t) =>
            m.campaigns.find((c) => c.id === m.attribution[t.id])?.name ??
            "Chưa gắn",
        )
      : tab === 0
        ? regions
        : group(
            (t) =>
              "Ngày " +
              (t.day < 8
                ? "01–07"
                : t.day < 15
                  ? "08–14"
                  : t.day < 22
                    ? "15–21"
                    : "22–28"),
          ).sort((a, b) => a[0].localeCompare(b[0]));
  const selected =
    read(slice) ?? [...left, ...right].find(([key]) => key === slice)?.[1];
  const selectedRows = Array.isArray(selected) ? selected : [];
  const late = rows.filter((t) => lateAcceptance(t, snap.now));
  const holds = snap.holds.filter((h) => !h.result).length;
  const status = (snap as Screen).health;
  const bars = (name: string, data: typeof left) => (
    <div className="vxBars">
      <h2>
        <ChartNoAxesCombined />
        {name}
      </h2>
      {data.slice(0, 6).map(([key, list]) => (
        <button
          key={key}
          aria-label={key + " · " + list.length}
          onClick={() => focus(key)}
        >
          {key}
          <span
            style={{
              width:
                (100 * list.length) /
                  Math.max(...data.map((x) => x[1].length)) +
                "%",
            }}
          />
          <strong>{list.length}</strong>
        </button>
      ))}
      {!data.length && <small>Chưa có dữ liệu trong kỳ.</small>}
    </div>
  );
  return (
    <div className="bview vx">
      <section className="bpanel">
        <div className="bline">
          <div className="bfilters">
            {labels.map((name, i) => (
              <button
                key={name}
                aria-pressed={tab === i}
                onClick={() => {
                  select(i);
                  focus("");
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <small>
            {campaign
              ? m.campaigns.find((c) => c.id === cid)?.name
              : "Tổng quan"}{" "}
            · {days} ngày
          </small>
        </div>
        <div className="vxCards">
          {metrics[tab].map(([label, value, target]) => (
            <button
              key={label}
              onClick={() =>
                typeof target === "string" ? go(target) : focus(label)
              }
            >
              {label} <ArrowUpRight />
              <strong>{value}</strong>
            </button>
          ))}
        </div>
        <div className="vxGrid">
          {bars(
            [
              "Nhu cầu theo sản phẩm",
              "Nhu cầu theo kênh",
              "Nhu cầu theo khu vực",
              "Nhu cầu theo thương hiệu",
            ][tab],
            left,
          )}
          {bars(
            [
              "Phân bố địa bàn",
              "Xu hướng tiếp nhận",
              "Số nhu cầu theo tuần",
              "Nhu cầu theo chiến dịch",
            ][tab],
            right,
          )}
        </div>
        {!!slice && (
          <div className="bpanel">
            <div className="bline">
              <h2>
                {slice} · {selectedRows.length} nhu cầu
              </h2>
              <div className="bfilters">
                {snap.seat === "Giám đốc" && (
                  <button
                    onClick={() =>
                      download([
                        {
                          name: "Nhu cầu",
                          rows: [
                            [
                              "Mã",
                              "Khách",
                              "Khu vực",
                              "Nguồn",
                              "Thương hiệu",
                              "Nhu cầu",
                              "Phụ trách",
                            ],
                            ...selectedRows.map((t) => [
                              t.id,
                              t.name,
                              t.region,
                              t.source,
                              t.brand,
                              t.interest,
                              t.owner,
                            ]),
                          ],
                        },
                      ])
                    }
                  >
                    Xuất danh sách
                  </button>
                )}
                <button onClick={() => focus("")}>Đóng</button>
              </div>
            </div>
            <div className="bfilters">
              {selectedRows.slice(0, 20).map((t) => (
                <button key={t.id} onClick={() => pick(t)}>
                  {t.name}
                  <ChevronRight />
                </button>
              ))}
              {selectedRows.length > 20 && <small>Hiện 20 hồ sơ đầu.</small>}
            </div>
          </div>
        )}
        <div className="bline">
          <div className="bfilters">
            <button onClick={() => go("exceptions")}>
              Cần kiểm tra · {todo.length}
            </button>
            <button onClick={() => go("exceptions")}>
              Chưa nhận sau 2 giờ · {late.length}
            </button>
            {!cid && (
              <button onClick={() => go("exceptions")}>
                Nghi trùng · {holds}
              </button>
            )}
          </div>
          <button onClick={() => go("intake")}>
            Tiếp nhận dữ liệu <ArrowUpRight />
          </button>
        </div>
        {status && (!status.redis || !status.worker) && (
          <p role="alert">
            Kiểm tra vận hành · {!status.redis ? "Redis gián đoạn." : ""}{" "}
            {!status.worker ? "Worker gặp lỗi." : ""}
          </p>
        )}
        {tab === 3 && (
          <small>
            Tái mua tính trên khách có từ hai đơn trong kỳ. ROI theo doanh số
            không phản ánh lợi nhuận.
          </small>
        )}
      </section>
    </div>
  );
}

export function FlowB({ snap, go }: { snap: Snapshot; go: Props["go"] }) {
  const rows = snap.data.filter(isTicket),
    m = snap.marketing;
  if (!m) return null;
  const blocks = [
    ["Nội dung", m.posts.length, "studio"],
    [
      "Đa kênh",
      m.posts.filter((p) => p.status === "Đã đăng thử").length,
      "publish",
    ],
    ["Web và form", m.assets.length, "form"],
    ["Sale đưa về", rows.filter((t) => !!t.life?.by).length, "field"],
    ["Tiếp nhận", rows.length, "intake"],
    ["Cần đối soát", snap.holds.filter((t) => !t.result).length, "exceptions"],
    ["Hồ sơ 360°", new Set(rows.map((t) => t.contactId)).size, "profiles"],
    ["Bàn giao", rows.filter((t) => t.stage >= 4).length, "sales"],
    ["Sale phản hồi", rows.filter((t) => t.stage === 6).length, "lifecycle"],
    ["Nhờ chăm sóc", rows.filter((t) => t.life?.request).length, "care"],
    [
      "Tiếp thị lại",
      rows.filter((t) => t.life?.runs.length).length,
      "remarketing",
    ],
    ["Kết quả", m.sales.length, "reports"],
  ] as const;
  return (
    <div className="bview vx">
      <section className="bpanel">
        <h2>Marketing ↔ Kinh doanh</h2>
        {[
          "01 · Nguồn thu hút và Sale ngoài thị trường",
          "02 · Tiếp nhận → Xác minh → Hồ sơ → Phân công",
          "03 · Phản hồi → Chăm sóc → Tái mua → Đo lường",
        ].map((title, i) => (
          <div key={title}>
            <p>{title}</p>
            <div className="vxCards">
              {blocks.slice(i * 4, i * 4 + 4).map(([label, n, key]) => (
                <button key={key} onClick={() => go(key)}>
                  {label} <ArrowUpRight />
                  <strong>{n}</strong>
                </button>
              ))}
            </div>
          </div>
        ))}
        <small>
          Khách quay lại → đối chiếu hồ sơ → giữ Sale cũ, mở nhu cầu mới. Phản
          hồi hoặc rút đồng ý → dừng chăm sóc.
        </small>
      </section>
    </div>
  );
}
