import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  ListChecks,
  Clock3,
  BarChart3,
  Megaphone,
  PhoneForwarded,
} from "lucide-react";
import { attention, totals, journey } from "../funnel";
import { type Lead, stages } from "./logic";
import { type Ctx, amount } from "./kit";
import { download } from "./Reports";

type Props = {
  analytics?: React.ReactNode;
  ctx: Ctx | null;
  rows: Lead[];
  route: string;
  open: (r: Lead) => void;
  goto: (h: string) => void;
  present: () => void;
  cid: string;
  choose: (id: string) => void;
  days: number;
  period: (n: number) => void;
};
type Action = {
  key: string;
  title: string;
  desc: string;
  who: string;
  urgent: boolean;
  open: () => void;
};
const compact = (x: number) =>
  Math.abs(x) >= 1e6 ? amount(x / 1e6) + " tr" : amount(x) + " đ";
const hint = [
  "So sánh lượt nhấp và tiếp cận trên các bài đăng thử.",
  "Rà đường dẫn, trang đích và biểu mẫu trước khi chi tiền.",
  "Làm rõ thông tin còn thiếu và kiểm tra trùng.",
  "Chỉ chăm sóc qua các kênh được đồng ý. Hồ sơ sẵn sàng đi thẳng sang Sale.",
  "Theo dõi riêng chờ nhận và chờ ghi kết quả.",
  "Đối chiếu kết quả theo nguồn đầu tiên của nhu cầu.",
];
export function Funnel({
  analytics,
  ctx,
  rows,
  route,
  open,
  goto,
  present,
  cid,
  choose,
  days,
  period,
}: Props) {
  const m = ctx?.m ?? null;
  const r = totals(rows, m, cid, days);
  const [filter, setFilter] = useState("Ưu tiên"),
    [detail, chooseDetail] = useState<null | {
      label: string;
      stage?: number;
      source?: string;
      start?: number;
      end?: number;
      late?: boolean;
    }>(null);
  const [limit, more] = useState(8);
  const focus = useRef<HTMLElement>(null);
  function select(item: typeof detail) {
    chooseDetail(item);
    more(8);
  }
  useEffect(() => {
    if (!detail) return;
    focus.current?.focus({ preventScroll: true });
    focus.current?.scrollIntoView({ block: "start" });
  }, [detail]);
  const [phase, setPhase] = useState(4);
  const current = m?.campaigns.find((c) => c.id === cid);
  const go = (h: string) => {
    if (current) ctx?.setCid(current.id);
    goto(h);
  };
  const restricted = ctx === null;
  const list = attention(r.data);
  const queue: Action[] = list.map((t) => ({
    key: t.id,
    title: t.name,
    desc: [
      t.late ? "Quá hạn" : "",
      t.callAt
        ? "Hẹn gọi lại"
        : t.stage === 4
          ? "Chờ Sale nhận"
          : t.stage === 5
            ? "Chờ ghi kết quả"
            : stages[t.stage],
      t.brand,
      t.region,
    ]
      .filter(Boolean)
      .join(" · "),
    who: t.owner,
    urgent: t.late,
    open: () => open(t),
  }));
  const others: Action[] = [];
  const match = (id: string) => !cid || id === cid;
  if (m && ctx) {
    for (const p of m.posts.filter(
      (p) => p.status === "Chờ duyệt" && match(p.campaign),
    ))
      others.push({
        key: p.id,
        title: p.title,
        desc: "Bài chờ duyệt · " + p.channel,
        who: "Giám đốc",
        urgent: true,
        open: () => {
          ctx?.setCid(p.campaign);
          goto("studio");
        },
      });
    for (const th of m.threads.filter(
      (t) =>
        (!cid || (t.lead && m.attribution[t.lead] === cid)) &&
        t.messages.filter((x) => x.dir !== "Nội bộ").at(-1)?.dir === "Khách",
    ))
      others.push({
        key: th.id,
        title: th.name,
        desc: th.source + " · Chưa trả lời",
        urgent: true,
        who: "Marketing",
        open: () => go("social-media"),
      });
    for (const w of m.desk?.work ?? [])
      if (w.state !== "Hoàn tất" && match(w.campaign))
        others.push({
          key: w.id,
          title: w.title,
          desc: w.page + " · " + w.state,
          urgent: w.due < ctx.now,
          who: w.owner,
          open: () => {
            ctx.setCid(w.campaign);
            goto("work");
          },
        });
  }
  const all = [...others, ...queue].sort(
    (a, b) => Number(b.urgent) - Number(a.urgent),
  );
  const shown =
    filter === "Quá hạn"
      ? queue.filter((t) => t.urgent)
      : filter === "Chờ nhận"
        ? queue.filter((t) => t.desc.includes("Chờ Sale nhận"))
        : filter === "Khác"
          ? others
          : all;
  const group = detail
    ? r.data.filter(
        (t) =>
          (!detail.late || t.late) &&
          (detail.stage === undefined || t.stage === detail.stage) &&
          (!detail.source || detail.source === t.source) &&
          t.stage >= (detail.start ?? 0) &&
          t.stage <= (detail.end ?? 6),
      )
    : [];
  const sources = Array.from(new Set(r.data.map((t) => t.source)))
    .map((k) => [k, r.data.filter((t) => t.source === k).length] as const)
    .sort((a, b) => b[1] - a[1]);
  const kpi = [
    ["Tổng Lead", amount(r.data.length), () => select({ label: "Tổng Lead" })],
    [
      "Đã bàn giao",
      amount(r.handed),
      () => select({ label: "Đã bàn giao", start: 4 }),
    ],
    ["Đơn mẫu", amount(r.orders), () => go("reports")],
    ["Doanh số", compact(r.revenue), () => go("reports")],
    ["Chi phí", compact(r.cost), () => go("cost")],
    [
      "ROI theo doanh số",
      r.cost ? amount(((r.revenue - r.cost) * 100) / r.cost) + "%" : "—",
      () => go("reports"),
    ],
  ] as const;
  const steps = [
    r.reach,
    r.clicks,
    r.steps.slice(0, 3).reduce((a, b) => a + b, 0),
    r.steps[3],
    r.steps[4] + r.steps[5],
    r.steps[6],
  ];
  const openLate = () => {
    select({ label: "Lead quá hạn", late: true });
    more(8);
  };
  const fail = ctx
    ? m?.campaigns.filter(
        (c) =>
          match(c.id) &&
          !m.assets.some(
            (a) => a.campaign === c.id && a.art.surface === "Form",
          ),
      )
    : null;
  return (
    <div className="bview">
      <div className="bline">
        <div className="bfilters">
          {m && (
            <select
              aria-label="Phạm vi chiến dịch"
              value={cid}
              onChange={(e) => {
                choose(e.target.value);
                select(null);
              }}
            >
              <option value="">Tất cả chiến dịch</option>
              {m.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Kỳ thống kê"
            value={days}
            onChange={(e) => period(Number(e.target.value))}
          >
            {[28, 14, 7].map((n) => (
              <option value={n} key={n}>
                {n} ngày · đến 28/12/2026
              </option>
            ))}
          </select>
        </div>
        <div className="bfilters">
          {ctx?.canExport && (
            <button
              onClick={() =>
                download([
                  {
                    name: "Phễu",
                    rows: [
                      ["Chiến dịch", current?.name ?? "Tất cả"],
                      ["Số ngày", String(days)],
                      ["Chỉ số", "Giá trị"],
                      ["Lead", String(r.data.length)],
                      ["Đã giao", String(r.handed)],
                      ["Đã nhận", String(r.received)],
                      ["Đơn", String(r.orders)],
                      ["Doanh số (đ)", String(r.revenue)],
                      ["Chi phí (đ)", String(r.cost)],
                      ["ROI", kpi[5][1]],
                      ["Tiếp cận", String(r.reach)],
                      ["Nhấp", String(r.clicks)],
                      ...stages.map((s, i) => [s, String(r.steps[i])]),
                    ],
                  },
                ])
              }
            >
              Xuất Excel
            </button>
          )}
          <button className="bpresent" onClick={present}>
            <BarChart3 />
            Trình bày
          </button>
        </div>
      </div>
      {route === "funnel" ? (
        <section className="bpanel">
          <h2>Phễu vận hành</h2>
          <p>
            Hai bước đầu tính lượt. Bốn bước sau phân nhóm {r.data.length} Lead
            theo trạng thái hiện tại.
          </p>
          <div className="bphases">
            {journey.map((x, i) => (
              <button
                key={x}
                aria-pressed={phase === i}
                onClick={() => setPhase(i)}
              >
                <span>
                  0{i + 1} · {x}
                </span>
                <strong>{amount(steps[i])}</strong>
                <small>
                  {
                    [
                      "lượt tiếp cận",
                      "lượt nhấp",
                      "đang làm rõ",
                      "đang phân loại",
                      "đang theo dõi",
                      "đã có kết quả",
                    ][i]
                  }
                </small>
              </button>
            ))}
          </div>
          <div className="bline">
            <p>{hint[phase]}</p>
            <button
              onClick={() => {
                if (phase < 2) go(phase ? "audit" : "channels");
                else
                  select({
                    label: journey[phase],
                    start: [0, 0, 0, 3, 4, 6][phase],
                    end: [0, 0, 2, 3, 5, 6][phase],
                  });
              }}
            >
              Xem chi tiết <ChevronRight />
            </button>
          </div>
        </section>
      ) : (
        <section className="bhero">
          <div>
            <small>
              ĐIỀU HÀNH &nbsp; / &nbsp; {current?.brand || "VinaKIN Group"}
            </small>
            <h1>
              {r.late
                ? r.late + " Lead cần xử lý ngay"
                : "Không có Lead quá hạn"}
            </h1>
            <p>
              {r.open} đang xử lý · {r.steps[4]} chờ Sale nhận · {r.steps[5]}{" "}
              chờ kết quả
            </p>
            <div className="bfilters">
              {r.late > 0 && (
                <button onClick={openLate}>
                  <Clock3 />
                  Xem Lead quá hạn
                </button>
              )}
              <button
                onClick={() => select({ label: "Chờ Sale nhận", stage: 4 })}
              >
                <PhoneForwarded />
                Chờ Sale nhận
              </button>
            </div>
          </div>
          <div className="bgoal">
            <small>Tỷ lệ bàn giao</small>
            <strong>
              {r.data.length
                ? amount((100 * r.handed) / r.data.length) + "%"
                : "—"}
            </strong>
            <progress
              max={r.data.length || 1}
              value={r.handed}
              aria-label="Tỷ lệ bàn giao"
            />
            <span>
              {r.handed} / {r.data.length} Lead · {r.received} đã nhận
            </span>
          </div>
        </section>
      )}
      {analytics}
      {!restricted && (
        <div className="bkpis">
          {kpi.map(([k, v, fn]) => (
            <button
              key={k}
              onClick={() => {
                more(8);
                fn();
              }}
            >
              <span>
                {k} <ArrowUpRight />
              </span>
              <strong>{v}</strong>
            </button>
          ))}
        </div>
      )}
      <div className="bgrid">
        <section
          className="bpanel"
          style={{ scrollMarginTop: 80 }}
          tabIndex={-1}
          ref={focus}
        >
          <div className="bline">
            <h2>
              <ListChecks />
              {detail ? detail.label : "Việc cần làm"} ·{" "}
              {detail ? group.length : shown.length}
            </h2>
            {detail ? (
              <button
                onClick={() => {
                  select(null);
                  more(8);
                }}
              >
                Quay lại
              </button>
            ) : (
              ctx && <button onClick={() => go("work")}>Giao việc</button>
            )}
          </div>
          {!detail && (
            <div className="bfilters">
              {["Ưu tiên", "Quá hạn", "Chờ nhận", ...(ctx ? ["Khác"] : [])].map(
                (f) => (
                  <button
                    key={f}
                    aria-pressed={f === filter}
                    onClick={() => {
                      setFilter(f);
                      more(8);
                    }}
                  >
                    {f === "Khác" ? "Việc khác" : f}
                  </button>
                ),
              )}
            </div>
          )}
          {!detail && !!fail?.length && filter === "Ưu tiên" && (
            <button className="bflag" onClick={() => go("audit")}>
              <Megaphone />
              {fail.length} chiến dịch cần kiểm tra biểu mẫu <ChevronRight />
            </button>
          )}
          <div className="brows">
            {detail
              ? group.slice(0, limit).map((t) => (
                  <button key={t.id} onClick={() => open(t)}>
                    <span>
                      <b>{t.name}</b>
                      <small>
                        {t.id} · {t.brand} · {stages[t.stage]}
                      </small>
                    </span>
                    <em>{t.owner}</em>
                    <ChevronRight />
                  </button>
                ))
              : shown.slice(0, limit).map((t) => (
                  <button key={t.key} onClick={t.open}>
                    <span>
                      <b>{t.title}</b>
                      <small className={t.urgent ? "bwarn" : ""}>
                        {t.desc}
                      </small>
                    </span>
                    <em>{t.who}</em>
                    <ChevronRight />
                  </button>
                ))}
          </div>
          {!(detail ? group : shown).length && (
            <p>Không có hồ sơ trong bộ lọc này.</p>
          )}
          {(detail ? group : shown).length > limit && (
            <button onClick={() => more(limit + 20)}>Xem thêm</button>
          )}
        </section>
        <div className="bstack">
          <section className="bpanel">
            <h2>Bảy bước của Lead</h2>
            {stages.map((label, i) => (
              <button
                className="bbar"
                key={label}
                onClick={() => {
                  select({ label, stage: i });
                  more(8);
                }}
              >
                <span>{label}</span>
                <i>
                  <i
                    style={{
                      width: (100 * r.steps[i]) / Math.max(...r.steps, 1) + "%",
                    }}
                  />
                </i>
                <b>{r.steps[i]}</b>
              </button>
            ))}
          </section>
          <section className="bpanel">
            <h2>Lead theo nguồn</h2>
            {sources.map(([source, n]) => (
              <button
                key={source}
                className="bbar"
                onClick={() => {
                  select({ label: source, source });
                  more(8);
                }}
              >
                <span>{source}</span>
                <i>
                  <i
                    style={{
                      width: (100 * n) / Math.max(sources[0][1], 1) + "%",
                    }}
                  />
                </i>
                <b>{n}</b>
              </button>
            ))}
            {!sources.length && <p>Chưa có dữ liệu.</p>}
          </section>
        </div>
      </div>
      <small>
        Chỉ số theo kỳ mẫu. Việc chờ xử lý gồm cả việc ngoài kỳ. Doanh số dùng
        bộ đơn giả định độc lập.
      </small>
    </div>
  );
}
