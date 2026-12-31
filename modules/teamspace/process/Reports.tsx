import { BoardLayout } from "../../../shared/ui/BoardLayout";
import { useState } from "react";
import { late, status, display, people, active, type Job } from "./logic/board";
import { useDesk } from "./ui";
export const metrics = [
  "Trạng thái nhiệm vụ",
  "Lý do thất bại",
  "Nhiệm vụ theo giai đoạn",
  "Người xử lý",
  "Hoạt động theo ngày",
];
const pages = [
  "Tổng quan",
  "Theo giai đoạn",
  "Người thực thi từng giai đoạn",
  "Người nhận của quy trình",
  "Dashboard",
];
export function Reports() {
  const { flow, filtered: data, now, query, go, open, manager, user } = useDesk();
  const [mode, select] = useState(query.get("report")==="dashboard" ? 4 : 0);
  const archive = query.get("withArchive") === "1";
  const acts = data.flatMap((t) => t.log);
  const panel = (n: number) => {
    const groups = [
      data.map((t) =>
        active(t) && !late(t, now) ? "Đang xử lý trong hạn" : status(t, now),
      ),
      data.filter((t) => t.stage === "failed").map((t) => t.reason || "Khác"),
      data.map((t) => flow.stages.find((s) => s.id === t.stage)!.name),
      data.map((t) => display(t.owner)),
      acts.map((l) => new Date(l.at).toLocaleDateString("vi-VN")),
    ][n];
    const totals = new Map<string, number>();
    if (n === 2 && groups.length)
      flow.stages.forEach((s) => totals.set(s.name, 0));
    groups.forEach((k) => totals.set(k, (totals.get(k) || 0) + 1));
    return (
      <section key={n}>
        <h3>{metrics[n]}</h3>
        {!groups.length && <p>Chưa có dữ liệu</p>}
        {Array.from(totals).map(([k, v]) => (
          <div key={k} className="bp-bar">
            <span>{k}</span>
            <meter min={0} max={groups.length} value={v} />
            <strong>{v}</strong>
          </div>
        ))}
      </section>
    );
  };
  const by = mode === 2;
  function stageMetrics(id: string, owner?: number) {
    const hits = acts.filter(
        (l) => l.from === id && (owner === undefined || owner === l.owner),
      ),
      failed = hits.filter((l) => l.to === "failed").length;
    const forward = hits.filter(
      (l) =>
        l.to !== "failed" &&
        flow.stages.findIndex((s) => s.id === l.to) >
          flow.stages.findIndex((s) => s.id === id),
    ).length;
    const current = data.filter(
      (t) => t.stage === id && (owner === undefined || t.owner === owner),
    );
    const total = hits.length + current.length;
    return [
      current.length,
      current.filter((t) => late(t, now)).length,
      hits.filter((l) => !l.late).length,
      hits.filter((l) => l.late).length,
      failed,
      total ? Math.round((forward * 100) / total) + "%" : "—",
    ];
  }
  const rows =
    mode === 3
      ? people.map((p, i) => {
          const list = data.filter((t) => t.owner === i);
          return [
            p.name,
            list.length,
            list.filter(active).length,
            list.filter((t) => late(t, now)).length,
            list.filter((t) => t.stage === "done").length,
            data.flatMap((t) => t.todo).filter((c) => c.by === i).length,
          ];
        })
      : flow.stages.flatMap((s) =>
          by
            ? people
                .map((p, i) => [s.name, p.name, ...stageMetrics(s.id, i)])
                .filter((r) => r[2] || r[4] || r[5])
            : [[s.name, ...stageMetrics(s.id)]],
        );
  const cols =
    mode === 3
      ? [
          "Thành viên",
          "Được giao",
          "Đang làm",
          "Quá hạn",
          "Hoàn thành",
          "Việc con",
        ]
      : [
          "Giai đoạn",
          ...(by ? ["Thành viên"] : []),
          "Hiện tại",
          "Quá hạn",
          "Rời bước đúng hạn",
          "Rời bước trễ",
          "Thất bại",
          "Tỷ lệ tiến",
        ];
  return (
    <div className="bp-page">
      <div className="bp-line">
        {pages.map((p, i) => (
          <button
            className={mode === i ? "chosen" : ""}
            key={p}
            onClick={() => select(i)}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="bp-line">
        <label>
          <input
            type="checkbox"
            checked={archive}
            onChange={(e) => go({ withArchive: e.target.checked ? "1" : "" })}
          />
          Gồm lưu trữ
        </label>
        <button onClick={() => open("filter")}>Lọc dữ liệu và ngày</button>
      </div>
      <div className="bp-stats">
        {Object.entries({
          "": "Tổng số",
          open: "Đang xử lý (gồm quá hạn)",
          late: "Quá hạn",
          done: "Hoàn thành",
          failed: "Thất bại",
        }).map(([k, n]) => (
          <button key={k} onClick={() => go({ pane: "list", stateJob: k })}>
            {n}
            <strong>
              {
                data.filter((j: Job) =>
                  k === "late"
                    ? late(j, now)
                    : k === "open"
                      ? active(j)
                      : !k || j.stage === k,
                ).length
              }
            </strong>
          </button>
        ))}
      </div>
      {mode === 4 || !mode ? (
        <BoardLayout board={"workflow."+flow.id+(mode===4?".dashboard":".overview")}
          user={String(user)} admin={manager && !flow.closed} className="bp-charts"
          title="Báo cáo quy trình"
          settings={mode===4 && manager && !flow.closed
            ? <button type="button" onClick={()=>open("metrics")}>Chỉ số được phép hiển thị</button> : undefined}
          cards={metrics.flatMap((title,i)=>!mode || (flow.metrics || metrics).includes(title)
            ? [{id:"metric"+i,title,content:panel(i)}] : [])} />
      ) : (
        <div className="bp-grid">
          <table>
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) => (
                    <td key={k}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Tỷ lệ tiến tính theo số lượt sang bước tiếp theo trên tổng lượt hiện
            có và đã rời bước.
          </p>
        </div>
      )}
    </div>
  );
}
