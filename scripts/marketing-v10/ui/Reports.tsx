import { useState } from "react";
import { Download, ChartColumn, FileSpreadsheet } from "lucide-react";
import {
  writeXlsx,
  readSheets,
  maxFile,
  type Sheet,
} from "../../../shared/data/logic/sheet";
import { amount, nameOf, options, val, type Ctx } from "./kit";
import { allocated, metrics } from "../suite";
import { breakdown, deliveryTime, rate } from "../cadence";
import { spend, sources } from "../spec";
import { Drawer } from "./Leads";
export function download(sheets: Sheet[]) {
  const url = URL.createObjectURL(
    new Blob([writeXlsx(sheets)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "VinaKIN-" + sheets[0].name + ".xlsx";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const header = ["Khoản chi", "Nguồn", "Từ ngày", "Đến ngày", "Số tiền"];
export function Costs({ ctx }: { ctx: Ctx }) {
  const { m, cid, act } = ctx,
    costs = m.costs.filter((c) => c.campaign === cid);
  const [error, warn] = useState(""),
    [pending, set] = useState<(typeof spend._output)[]>([]);
  const total = costs.reduce((s, c) => s + c.amount, 0);
  const budget = m.campaigns.find((c) => c.id === cid)!.budget;
  async function read(file: File) {
    set([]);
    warn("");
    try {
      if (file.size > maxFile) throw Error();
      const [s] = await readSheets(file.name, await file.arrayBuffer());
      if (
        !s ||
        header.some((x, i) => s.rows[0]?.[i] !== x) ||
        s.rows.length < 2 ||
        s.rows.length > 1001
      )
        throw Error();
      const batch = [];
      for (const [i, r] of s.rows.slice(1).entries()) {
        const parsed = spend.safeParse({
          title: r[0],
          source: r[1],
          from: Number(r[2]),
          to: Number(r[3]),
          amount: Number(r[4]),
        });
        if (!parsed.success || parsed.data.from > parsed.data.to) {
          warn(
            "Kiểm tra dòng " +
              (i + 2) +
              " · tên, nguồn, ngày 1–28 và số tiền dương.",
          );
          return;
        }
        batch.push(parsed.data);
      }
      set(batch);
    } catch {
      warn("Cần tệp theo mẫu, 1–1.000 khoản chi, tối đa 10 MB.");
    }
  }
  return (
    <>
      <section className="card vstack">
        <div className="vbar">
          <h3>Chi phí · {amount(total)} ₫</h3>
          <span className="badge">Ngân sách {amount(budget)} ₫</span>
          <b>
            {total > budget ? "Vượt " : "Còn "}
            {amount(Math.abs(budget - total))} ₫
          </b>
        </div>
        <form
          className="vbar"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.currentTarget,
              d = new FormData(f);
            if (
              await act({
                kind: "cost",
                campaign: cid,
                rows: [
                  {
                    title: val(d, "name"),
                    source: val(d, "source"),
                    from: Number(val(d, "from")),
                    to: Number(val(d, "to")),
                    amount: Number(val(d, "amount")),
                  },
                ],
              })
            )
              f.reset();
          }}
        >
          <label>
            Khoản chi
            <input required name="name" />
          </label>
          <label>
            Nguồn<select name="source">{options([...new Set([...sources, ...m.settings.filter(s=>s.name==="Nguồn").map(s=>s.title)])])}</select>
          </label>
          {["from", "to"].map((n, i) => (
            <label key={n}>
              {i ? "Đến ngày" : "Từ ngày"}
              <input
                type="number"
                name={n}
                required
                min={1}
                max={28}
                defaultValue={i ? 28 : 1}
              />
            </label>
          ))}
          <label>
            Chi phí (₫)
            <input
              required
              name="amount"
              type="number"
              min="1"
              max="1000000000000"
            />
          </label>
          <button className="btn primary">Thêm chi phí</button>
        </form>
        <div className="vbar">
          <button
            className="link"
            onClick={() =>
              download([
                {
                  name: "Mẫu chi phí",
                  rows: [header, ["Thiết kế", "Website", "1", "7", "350000"]],
                },
              ])
            }
          >
            <FileSpreadsheet size={17} /> Tải mẫu Excel
          </button>
          <input
            type="file"
            aria-label="Nhập chi phí Excel"
            accept=".xlsx,.csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void read(f);
            }}
          />
          {(["Google Ads", "Meta"] as const).map((source) => (
            <button
              className="btn"
              key={source}
              disabled={costs.some((c) => c.key && c.source === source)}
              onClick={() => act({ kind: "ads", source, campaign: cid })}
            >
              Lấy số thử · {source}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        {pending.length > 0 && (
          <div className="vbar">
            <b>
              {pending.length} dòng ·{" "}
              {amount(pending.reduce((s, c) => s + c.amount, 0))} ₫
            </b>
            <button
              className="btn primary"
              onClick={async () => {
                if (await act({ kind: "cost", campaign: cid, rows: pending }))
                  set([]);
              }}
            >
              Xác nhận nhập
            </button>
            <button onClick={() => set([])}>Hủy</button>
          </div>
        )}
      </section>
      <section className="card vtable">
        <table>
          <thead>
            <tr>
              {header.map((n) => (
                <th key={n}>{n}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {costs.map((r, i) => (
              <tr key={i}>
                <td>{r.title}</td>
                <td>{r.source}</td>
                <td>{r.from}</td>
                <td>{r.to}</td>
                <td>{amount(r.amount)} ₫</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
export function Reports({ ctx }: { ctx: Ctx }) {
  const { m, tickets, canExport } = ctx;
  const [filter, choose] = useState(ctx.reportScope?.campaign ?? ""),
    [allDates, showAllDates] = useState(false),
    [from, a] = useState(29 - (ctx.reportScope?.days ?? 28)),
    [to, b] = useState(28),
    [detail, pick] = useState("");
  const match = (id: string) => !filter || filter === id,
    within = (d: number) => d >= from && d <= to;
  const rows = tickets.filter(
    (t) => match(m.attribution[t.id]) && within(t.day),
  );
  const sales = m.sales.filter((x) => match(x.campaign) && within(x.day)),
    costs = m.costs.filter(
      (x) => match(x.campaign) && allocated(x, from, to) > 0,
    );
  const all = [...new Set([...rows, ...costs, ...sales].map((x) => x.source))];
  function calc(k?: string) {
    const records = rows.filter((t) => !k || t.source === k),
      orders = sales.filter((x) => !k || x.source === k);
    const salesValue = orders.reduce((s, x) => s + x.amount, 0),
      cost = costs
        .filter((x) => !k || x.source === k)
        .reduce((s, x) => s + allocated(x, from, to), 0);
    const { roi, roas, aov } = metrics(salesValue, cost, orders.length);
    return [
      k || "Tất cả",
      String(records.length),
      String(records.filter((t) => t.stage >= 4).length),
      String(orders.length),
      String(salesValue),
      String(cost),
      roi === null ? "—" : amount(roi) + "%",
      roas === null ? "—" : amount(roas),
      aov === null ? "—" : String(Math.round(aov)),
    ];
  }
  const labels = [
      "Nguồn",
      "Lead",
      "Đã giao",
      "Đơn mẫu",
      "Doanh số",
      "Chi phí",
      "ROI",
      "ROAS",
      "TB đơn",
    ],
    total = calc(),
    results = all.map(calc).sort((a, b) => Number(b[1]) - Number(a[1]));
  const posts = m.posts.filter(
    (p) =>
      match(p.campaign) &&
      p.status === "Đã đăng thử" &&
      within(new Date(p.due + 25200000).getUTCDate()),
  );
  const postStats = [
    ["Kênh", "Bài", "Tiếp cận", "Nhấp", "CTR"],
    ...posts.map((p) => [
      p.channel,
      p.title,
      String(p.reach),
      String(p.clicks),
      p.reach ? amount((p.clicks / p.reach) * 100) + "%" : "—",
    ]),
  ];
  const mail = m.batches.filter((x) => {
    const day = new Date(x.due + 25200000);
    return (
      match(x.campaign) &&
      (allDates ||
        (day.getUTCFullYear() === 2026 &&
          day.getUTCMonth() === 11 &&
          within(day.getUTCDate())))
    );
  });
  const sheets = [
    { name: "Hiệu quả", rows: [labels, ...results, total] },
    { name: "Bài đăng", rows: postStats },
    {
      name: "Chăm sóc",
      rows: [
        [
          "Kênh",
          "Tên đợt",
          "Trạng thái",
          "Lượt thử",
          "Bị chặn",
          "Kỳ",
          "Giờ dự kiến",
          "Bản",
          "Mở",
          "Nhấp",
          "Tỷ lệ mở",
          "Tỷ lệ nhấp",
        ],
        ...mail.flatMap((x) =>
          breakdown(x).map((g) => [
            x.channel,
            g.title,
            x.status,
            String(g.sent),
            String(x.status === "Đã chạy thử" ? g.planned - g.sent : 0),
            x.repeat ? x.occurrence + "/" + x.repeat.times : "—",
            deliveryTime(x.due),
            x.alternate ? g.variant : "—",
            ...(x.channel === "Email"
              ? [
                  String(g.open),
                  String(g.clicked),
                  rate(g.open, g.sent),
                  rate(g.clicked, g.sent),
                ]
              : ["—", "—", "—", "—"]),
          ]),
        ),
      ],
    },
    {
      name: "Chi phí",
      rows: [
        ["Chiến dịch", "Nguồn", "Khoản", "Phân bổ"],
        ...costs.map((c) => [
          nameOf(m, c.campaign),
          c.source,
          c.title,
          String(allocated(c, from, to)),
        ]),
      ],
    },
  ];
  return (
    <>
      <div className="vbar">
        <select
          aria-label="Lọc chiến dịch"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Toàn bộ chiến dịch</option>
          {m.campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label>
          Từ ngày
          <select value={from} onChange={(e) => a(+e.target.value)}>
            {options(Array.from({ length: to }, (_, i) => String(i + 1)))}
          </select>
        </label>
        <label>
          Đến ngày
          <select value={to} onChange={(e) => b(+e.target.value)}>
            {options(
              Array.from({ length: 29 - from }, (_, i) => String(i + from)),
            )}
          </select>
        </label>
        <label className="vcheck">
          <input
            type="checkbox"
            checked={allDates}
            onChange={(e) => showAllDates(e.target.checked)}
          />
          Chăm sóc · gồm cả lịch ngoài kỳ
        </label>
        {canExport && (
          <button className="btn primary" onClick={() => download(sheets)}>
            <Download size={17} /> Xuất Excel · 4 trang
          </button>
        )}
      </div>
      <div className="vkpis">
        {[1, 2, 4, 5].map((i) => (
          <div className="card" key={i}>
            {labels[i]}
            <strong>
              {amount(+total[i])}
              {i > 2 ? " ₫" : ""}
            </strong>
          </div>
        ))}
      </div>
      <div className="vsplit">
        <section className="card vstack">
          <h3>
            <ChartColumn /> Lead theo nguồn
          </h3>
          {results.map((r) => (
            <button className="vrank" key={r[0]} onClick={() => pick(r[0])}>
              <span>{r[0]}</span>
              <i>
                <b
                  style={{
                    width: (+r[1] / Math.max(1, +results[0][1])) * 100 + "%",
                  }}
                />
              </i>
              {r[1]}
            </button>
          ))}
          {!results.length && <p>Kỳ này chưa có dữ liệu.</p>}
        </section>
        <section className="card vstack">
          <h3>Hiệu quả phân phối</h3>
          <div className="vpair">
            {[6, 7, 8].map((i) => (
              <div key={i}>
                {labels[i]}
                <h2>
                  {i === 8 && total[i] !== "—"
                    ? amount(Number(total[i])) + " ₫"
                    : total[i]}
                </h2>
              </div>
            ))}
            <div>
              Chi phí / Lead
              <h2>
                {rows.length
                  ? amount(Math.round(+total[5] / rows.length)) + " ₫"
                  : "—"}
              </h2>
            </div>
          </div>
          <p>
            Doanh số từ đơn giả định độc lập. Chi phí chia đều theo ngày trong
            kỳ 01–28/12. ROI tính trên doanh số trừ chi phí Marketing. Dấu gạch
            ngang chỉ tỷ lệ chưa tính được.
          </p>
        </section>
      </div>
      {sheets.slice(0, 3).map((s) => (
        <section key={s.name} className="card vtable">
          <h3>{s.name}</h3>
          <table>
            <thead>
              <tr>
                {s.rows[0].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.rows.slice(1).map((r, i) => (
                <tr key={i}>
                  {r.map((x, j) => (
                    <td key={j}>{/^\d+$/.test(x) ? amount(+x) : x}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      {detail && (
        <Drawer title={"Lead · " + detail} close={() => pick("")}>
          {rows
            .filter((x) => x.source === detail)
            .map((t) => (
              <button
                key={t.id}
                className="task"
                onClick={() => {
                  pick("");
                  ctx.pick(t);
                }}
              >
                {t.name} · {t.id}
                {m.threads.filter(h=>h.lead===t.id && h.source==="Chatbot").map(h=><small key={h.id}> · Chatbot · {h.id}</small>)}
              </button>
            ))}
        </Drawer>
      )}
    </>
  );
}
