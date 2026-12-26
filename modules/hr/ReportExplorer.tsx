import { useState } from "react";
import { library, reportView, mayReadReports, type ReportLine } from "./logic/reporting";
import { Panel, useHr, Grid, num } from "./ui";
import { download } from "./ImportWizard3Step";
import { stamp, vietnam } from "./logic/schedule";
import { grants } from "./logic/access";
import { fold } from "./logic/import";

type Preferences = { title: string; person: string; interval: string; hidden: number[]; favorites: number[] };
function read(key: string): Preferences {
  const initial = { title: "", person: "", interval: "day", hidden: [], favorites: [] };
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(stored?.favorites) && Array.isArray(stored?.hidden)) return stored;
  } catch {}
  return initial;
}
export function ReportExplorer() {
  const { selected, db, me, rows, from, to, today, time, filter, show, save, notice } = useHr(),
    key = "vk.hr.report." + me.id;
  const [prefs, set] = useState(() => read(key)),
    [q, query] = useState(""),
    [category, group] = useState(""),
    [sort, order] = useState(0),
    [source, expand] = useState<ReportLine>();
  const patch = (p: Partial<Preferences>) => {
    set({ ...prefs, ...p });
    expand(undefined);
  };
  const reports = library
    .map(([area, title, desc], id) => ({ area, title, desc, id }))
    .filter(
      (x) =>
        !db.system?.hiddenReports.includes(x.title) &&
        fold(x.title).includes(fold(q)) &&
        (!category || category === x.area || (category === "★" && prefs.favorites.includes(x.id))),
    );
  const [choice, pick] = useState(filter.status);
  const report = reports.find((x) => x.title === choice) ?? reports[0];
  if (!mayReadReports(db, me.id)) return null;
  const people = selected.filter(
    (p) => (!prefs.title || p.title === prefs.title) && (!prefs.person || p.id === prefs.person),
  );
  const data = reportView(
    db,
    me.id,
    people,
    rows,
    from,
    to,
    today,
    report?.id ?? 0,
    prefs.interval,
    filter.shift,
  );
  const list = data.lines.slice().sort((a, b) => {
    const at = Math.abs(sort) - 1;
    if (at < 0) return 0;
    const x = a.cells[at],
      y = b.cells[at];
    return (
      Math.sign(sort) *
      (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "vi"))
    );
  });
  const visible = data.heads.map((_, i) => i).filter((i) => !prefs.hidden.includes(i) || i === 0);
  const value = (x: string | number) =>
    typeof x === "number" ? num(x) : /^\d{4}-\d\d-\d\d$/.test(x) ? stamp(x) : x;
  const context = [
    stamp(from) + " – " + stamp(to),
    filter.org,
    filter.shift,
    prefs.person,
    prefs.title,
    vietnam(time).replace("T", " "),
  ]
    .filter(Boolean)
    .join(" · ");
  const stars = prefs.favorites;
  const toggle = (list: number[], i: number) =>
    list.includes(i) ? list.filter((v) => v !== i) : [...list, i];
  const choose = (s: string) => {
    pick(s);
    order(0);
    patch({ hidden: [] });
  };
  const remember = () => {
    try {
      localStorage.setItem(key, JSON.stringify(prefs));
      notice("Đã lưu bộ lọc cá nhân trên máy.");
    } catch {
      notice("Không lưu được bộ lọc.");
    }
  };
  return (
    <Panel title={"Thư viện báo cáo · " + reports.length}>
      <div className="h-pad h-wrap vk-report-filters">
        <input
          aria-label="Tìm báo cáo"
          placeholder="Tìm báo cáo…"
          value={q}
          onChange={(e) => {
            query(e.target.value);
            choose("");
          }}
        />
        <select
          aria-label="Nhóm báo cáo"
          value={category}
          onChange={(e) => {
            group(e.target.value);
            choose("");
          }}
        >
          <option value="">Tất cả nhóm</option>
          <option value="★">★ Yêu thích</option>
          {[...new Set(library.map((x) => x[0]))].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {report && (
          <>
            <select
              value={report.title}
              aria-label="Báo cáo mở rộng"
              onChange={(e) => choose(e.target.value)}
            >
              {reports.map((x) => (
                <option key={x.id}>{x.title}</option>
              ))}
            </select>
            <button
              aria-label="Yêu thích"
              aria-pressed={stars.includes(report.id)}
              onClick={() => {
                const favorites = toggle(stars, report.id);
                patch({ favorites });
                try {
                  localStorage.setItem(key, JSON.stringify({ ...prefs, favorites }));
                } catch {
                  notice("Không lưu được yêu thích.");
                }
              }}
            >
              {stars.includes(report.id) ? "★" : "☆"}
            </button>
          </>
        )}
      </div>
      {report ? (
        <div className="h-pad">
          <div className="h-wrap vk-report-filters">
            <select
              aria-label="Chức danh"
              value={prefs.title}
              onChange={(e) => patch({ title: e.target.value, person: "" })}
            >
              <option value="">Tất cả chức danh</option>
              {[...new Set(selected.map((p) => p.title))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Nhân viên báo cáo"
              value={prefs.person}
              onChange={(e) => patch({ person: e.target.value })}
            >
              <option value="">Mọi nhân viên</option>
              {selected
                .filter((p) => !prefs.title || prefs.title === p.title)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            {[5, 7].includes(report.id) && (
              <select
                aria-label="Gộp theo"
                value={prefs.interval}
                onChange={(e) => patch({ interval: e.target.value })}
              >
                <option value="day">Ngày</option>
                <option value="week">Tuần</option>
                <option value="month">Tháng</option>
              </select>
            )}
            <select aria-label="Sắp xếp" value={sort} onChange={(e) => order(+e.target.value)}>
              <option value={0}>Sắp xếp</option>
              {data.heads.map((h, i) => (
                <optgroup key={h} label={h}>
                  <option value={i + 1}>{h} ↑</option>
                  <option value={-i - 1}>{h} ↓</option>
                </optgroup>
              ))}
            </select>
            <button onClick={remember}>Lưu bộ lọc</button>
            {grants(db, me.id, "Đơn từ", "Xuất") && (
              <>
                <button
                  disabled={!list.length}
                  onClick={async () => {
                    if (
                      await save(
                        { action: "exportReport", label: report.title, people: people.map((p) => p.id) },
                        "Đã ghi nhật ký xuất báo cáo.",
                        true,
                      )
                    )
                      download("VinaKIN-" + report.id, [
                        [report.title],
                        [context],
                        visible.map((i) => data.heads[i]),
                        ...list.map((r) => visible.map((i) => String(r.cells[i]))),
                        visible.map((i) => String(data.totals[i])),
                      ]);
                  }}
                >
                  Xuất Excel
                </button>
                <button
                  disabled={!list.length}
                  onClick={async () => {
                    if (
                      await save(
                        { action: "exportReport", label: report.title, people: people.map((p) => p.id) },
                        "Đã tạo bản in.",
                        true,
                      )
                    )
                      window.print();
                  }}
                >
                  In A4
                </button>
              </>
            )}
          </div>
          <details>
            <summary>Chọn cột</summary>
            <div className="h-wrap">
              {data.heads.map(
                (x, i) =>
                  i > 0 && (
                    <label key={x}>
                      <input
                        type="checkbox"
                        checked={!prefs.hidden.includes(i)}
                        onChange={() => patch({ hidden: toggle(prefs.hidden, i) })}
                      />
                      {x}
                    </label>
                  ),
              )}
            </div>
          </details>
          <section className="vk-report-print">
            <h3>{report.title}</h3>
            <p>{context}</p>
            <p>{report.desc}</p>
            <Grid
              heads={visible.map((i) => data.heads[i])}
              rows={list.map((line) =>
                visible.map((i) => (
                  <button
                    key={i}
                    type="button"
                    className="h-link"
                    onClick={() =>
                      line.request
                        ? show({ type: "thread", id: line.request })
                        : line.sources?.length
                          ? expand(line)
                          : show({ type: "day", employee: line.employee, day: line.day })
                    }
                  >
                    {value(line.cells[i])}
                  </button>
                )),
              )}
            />
            {list.length > 0 && (
              <p>
                <b>Tổng · {list.length} dòng</b>{" "}
                {visible
                  .filter((i) => i > 0 && data.totals[i] !== "")
                  .map((i) => data.heads[i] + " " + value(data.totals[i]))
                  .join(" · ")}
              </p>
            )}
            <table className="vk-print-only">
              <thead>
                <tr>
                  {visible.map((i) => (
                    <th key={i}>{data.heads[i]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((r, k) => (
                  <tr key={k}>
                    {visible.map((i) => (
                      <td key={i}>{value(r.cells[i])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {source && (
            <div className="ho-result">
              <button onClick={() => expand(undefined)}>Đóng dữ liệu nguồn</button>
              <div className="h-wrap">
                {source.sources
                  ?.filter((x) => people.some((p) => p.id === x.employee))
                  .map((x) => (
                    <button key={x.employee + x.day} onClick={() => show({ type: "day", ...x })}>
                      {x.employee} · {stamp(x.day)}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="h-pad">Không có báo cáo phù hợp.</p>
      )}
    </Panel>
  );
}
