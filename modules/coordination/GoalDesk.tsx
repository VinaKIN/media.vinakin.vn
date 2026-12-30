import { Columns } from "./Columns";
import { useState } from "react";
import {
  ArrowUpRight,
  GripVertical,
  LockKeyhole,
  ShieldCheck,
  ChevronRight,
  Network,
  ChartBar,
} from "lucide-react";
import {
  actual,
  behind,
  weighted,
  score,
  measured,
  canSee,
  viewable,
  people,
  faces,
  manager,
  type Goal,
} from "./logic/model";
import {
  Stats,
  Empty,
  Pager,
  amount,
  fold,
  timeline,
  type Desk,
} from "./Review";
import { Settings, period, groupName, when } from "./GoalForms";
import { Insight, Analysis, Heat, Ranks, Risk } from "./GoalInsights";
import {
  Brief,
  GoalFilters,
  scopeList,
  Quick,
  Inline,
  Bulk,
  GoalPanels,
} from "./GoalTools";
export function GoalDesk({ d }: { d: Desk }) {
  const { page, m, q, user, go, open, send } = d;
  const p = period(d),
    [collapsed, hide] = useState<string[]>([]);
  const all = m.goals.filter((g) => viewable(m, user, g) && g.cycle === p.id),
    mine = all.filter((g) => g.owner === user);
  const sub = page === "mine" ? mine : all,
    actor = q.get("owner"),
    filter = q.get("filter") || "",
    sort = q.get("sort");
  const scope = sub.filter(
    (g) =>
      (!actor || String(g.owner) === actor) &&
      (!q.get("area") || scopeList(g).includes(q.get("area")!)) &&
      (q.get("panel") === "search" ||
        fold(
          [g.id, g.title, people[g.owner].name, g.scope, ...g.partners].join(
            " ",
          ),
        ).includes(d.query)),
  );
  const rows = scope.filter(
    (g) =>
      (!q.get("isolate") || g.id === q.get("isolate")) &&
      (!q.get("face") || String(g.face) === q.get("face")) &&
      (!filter ||
        (filter === "risk"
          ? behind(m, g)
          : filter === "done"
            ? score(m, g) >= 100
            : filter === "active"
              ? score(m, g) < 100
              : !g.locked)),
  );
  const sorted = [...rows].sort((a, b) =>
    sort === "asc"
      ? score(m, a) - score(m, b)
      : sort === "desc"
        ? score(m, b) - score(m, a)
        : sort === "name"
          ? a.title.localeCompare(b.title, "vi")
          : 0,
  );
  const selected = rows.find((g) => g.id === q.get("pick")) || rows[0],
    offset = (Math.max(Number(q.get("pg")) || 1, 1) - 1) * 20;
  const advanced = manager(user);
  const mini = (g: Goal) => (
    <button key={g.id} className="kg-mini" onClick={() => open(g.id)}>
      <b>{g.title}</b>
      <span>
        {people[g.owner].name} · {score(m, g)}%
      </span>
      <progress value={Math.min(100, score(m, g))} max={100} />
    </button>
  );
  const toolbar = (
    <GoalFilters key={user + page + p.id} d={d} gs={sub} n={rows.length} />
  );
  const panels = <GoalPanels d={d} gs={all} />;
  if (page === "settings")
    return (
      <>
        {panels}
        <Settings d={d} all={all} />
      </>
    );
  if (page === "map")
    return (
      <>
        {panels}
        {toolbar}
        <div className="kg-grid">
          {faces.map((f, i) => (
            <section key={f} className="kg-card">
              <h2>{f}</h2>
              {rows.filter((g) => g.face === i).map(mini)}
              {!rows.some((g) => g.face === i) && (
                <Empty text="Chưa có chỉ tiêu trong phạm vi này." />
              )}
            </section>
          ))}
        </div>
      </>
    );
  function branch(g: Goal, level: number): React.ReactNode {
    return (
      <div key={g.id} className="kg-branch">
        <div
          className="kg-row"
          draggable={advanced && !g.locked}
          onDragStart={(e) => e.dataTransfer.setData("text/plain", g.id)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (advanced)
              open(
                "relocate",
                e.dataTransfer.getData("text/plain") + "," + g.id,
              );
          }}
        >
          {rows.some((x) => x.parent === g.id) ? (
            <button
              onClick={() =>
                hide(
                  collapsed.includes(g.id)
                    ? collapsed.filter((x) => x !== g.id)
                    : [...collapsed, g.id],
                )
              }
              aria-label={"Thu mở " + g.title}
              aria-expanded={!collapsed.includes(g.id)}
            >
              <ChevronRight
                style={{
                  transform: collapsed.includes(g.id) ? "" : "rotate(90deg)",
                }}
              />
            </button>
          ) : (
            <GripVertical />
          )}
          {mini(g)}
          {advanced &&
            !g.split &&
            !measured(m, g) &&
            !g.locked &&
            g.mode === "Thuận" &&
            !all.some((t) => t.parent === g.id) && (
              <button
                className="kg-link"
                onClick={() => open(g.id, "allocate")}
              >
                Phân bổ
              </button>
            )}
          {advanced && (
            <select
              aria-label={"Cấp trên của " + g.title}
              value={g.parent}
              disabled={g.locked}
              onChange={(e) => open("relocate", g.id + "," + e.target.value)}
            >
              <option value="">Cấp cao nhất</option>
              {all
                .filter((x) => x.id !== g.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
          )}
        </div>
        {!collapsed.includes(g.id) &&
          level < rows.length &&
          rows
            .filter((x) => x.parent === g.id)
            .map((x) => branch(x, level + 1))}
      </div>
    );
  }
  if (page === "tree")
    return (
      <>
        {panels}
        {toolbar}
        <section className="kg-card">
          <h2>
            <Network /> VinaKIN · Phân bổ mục tiêu
          </h2>
          <p>
            Kéo chỉ tiêu vào mục tiêu cha hoặc chọn cấp trực tiếp. Điểm tổng chỉ
            tính các mục tiêu cuối nhánh.
          </p>
          {rows
            .filter((g) => !rows.some((x) => x.id === g.parent))
            .map((g) => branch(g, 1))}
          {!rows.length && <Empty />}
        </section>
      </>
    );
  if (page === "kr")
    return (
      <>
        {panels}
        {toolbar}
        <div className="kg-grid">
          {rows.map((g) => (
            <section className="kg-card" key={g.id}>
              <h2>{g.title}</h2>
              <p>
                {g.checked.length} / {g.kr.length} kết quả then chốt
              </p>
              {g.kr.map((x) => (
                <label className="kg-check" key={x}>
                  <input
                    type="checkbox"
                    checked={g.checked.includes(x)}
                    disabled={g.locked || !canSee(user, g.owner)}
                    onChange={() => send({ kind: "kr", id: g.id, value: x })}
                  />
                  {x}
                </label>
              ))}
              <button className="kg-link" onClick={() => open(g.id)}>
                Mở chỉ tiêu →
              </button>{" "}
              {canSee(user, g.owner) && !g.locked && (
                <button className="kg-link" onClick={() => open(g.id, "krAdd")}>
                  {" "}
                  + Thêm KR
                </button>
              )}
            </section>
          ))}
          {!rows.length && <Empty />}
        </div>
      </>
    );
  if (page === "members" || page === "ranking")
    return (
      <>
        {panels}
        {toolbar}
        <section className="kg-card">
          <div className="kg-row">
            <h2>
              <ChartBar />{" "}
              {page === "ranking"
                ? "Xếp hạng theo điểm có trọng số"
                : "Mục tiêu theo người phụ trách"}
            </h2>
            <select
              aria-label="Nhóm xếp hạng"
              value={q.get("group") || "person"}
              onChange={(e) => go({ group: e.target.value })}
            >
              <option value="person">Cá nhân</option>
              <option value="team">Phòng ban</option>
              <option value="scope">Phạm vi</option>
            </select>
          </div>
          <Ranks d={d} gs={rows} />
          <small>Bấm vào hàng để xem bảng điểm của nhóm.</small>
        </section>
      </>
    );
  const risk = scope.filter((g) => behind(m, g)).length;
  const chart = ["home", "mine", "reports"].includes(page);
  const key = "vk.goal.layout." + user + "." + page;
  let reversed = false;
  try {
    reversed = localStorage.getItem(key) === "table";
  } catch {}
  const tableFirst = q.get("layout") ? q.get("layout") === "table" : reversed;
  function layout() {
    const next = tableFirst ? "charts" : "table";
    go({ layout: next }, true);
    try {
      localStorage.setItem(key, next);
    } catch {}
  }
  const visuals =
    selected && chart ? (
      page === "reports" ? (
        <Analysis d={d} gs={scope} g={selected} />
      ) : (
        <Insight d={d} g={selected} gs={sub} />
      )
    ) : null;
  return (
    <>
      {panels}
      {page === "home" && <Brief d={d} gs={all} />}
      {chart && (
        <Stats
          d={d}
          items={[
            ["Chỉ tiêu", scope.length, "Trong phạm vi đã chọn", ""],
            [
              "Điểm có trọng số",
              weighted(m, scope) + "%",
              "Xem mục tiêu đang mở",
              "unlocked",
            ],
            ["Chậm tiến độ", risk, "Theo ngưỡng từng KPI", "risk"],
            [
              "Đã đạt đích",
              scope.filter((g) => score(m, g) >= 100).length,
              "Kết quả cả kỳ",
              "done",
            ],
          ]}
        />
      )}
      {toolbar}
      {visuals && (
        <div
          className={"gx-layout" + (tableFirst ? " gx-end" : "")}
          draggable
          onDragStart={(e) => e.dataTransfer.setData("text/gx", "graph")}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            if (e.dataTransfer.getData("text/gx") === "table") layout();
          }}
        >
          {visuals}
        </div>
      )}
      <section
        className="kg-card kg-list gx-list"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          if (e.dataTransfer.getData("text/gx") === "graph") layout();
        }}
      >
        <div className="kg-row">
          <h2>
            {page === "reports"
              ? "So sánh theo kỳ"
              : page === "review"
                ? "Đánh giá hai chiều"
                : page === "score"
                  ? "Bảng điểm và trọng số"
                  : "Bảng chỉ tiêu"}{" "}
            <small>· {rows.length}</small>
          </h2>
          <div className="kg-tools">
            <Bulk d={d} gs={sorted} />
            {visuals && (
              <button
                className="kg-link"
                onClick={layout}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/gx", "table")}
                title="Đổi thứ tự hoặc kéo thả"
              >
                <GripVertical />
                {tableFirst ? "Biểu đồ trước" : "Bảng trước"}
              </button>
            )}
          </div>
        </div>
        {rows.length ? (
          <Columns
            key={user + page}
            account={
              user + ".goal." + (page === "reports" ? "reports" : "list")
            }
            labels={[
              "Chỉ tiêu",
              ...(page === "reports" ? ["Phạm vi", "Cách tính"] : ["Trọng số"]),
              "Thực tế / Đích",
              "Hoàn thành",
              "So với mốc",
              "Thao tác",
            ]}
          >
            <thead>
              <tr>
                <th>Chỉ tiêu · Phụ trách</th>
                {page === "reports" ? (
                  <>
                    <th>Phạm vi</th>
                    <th>Cách tính</th>
                  </>
                ) : (
                  <th>Trọng số</th>
                )}
                <th>Thực tế / Đích</th>
                <th>
                  <button
                    onClick={() =>
                      go({ sort: sort === "asc" ? "desc" : "asc" })
                    }
                  >
                    Hoàn thành ↕
                  </button>
                </th>
                <th>
                  {page === "review"
                    ? "Đánh giá"
                    : "Mốc " + when(p.asOf).slice(0, 5)}
                </th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {sorted.slice(offset, offset + 20).map((g) => {
                const n = actual(m, g),
                  s = score(m, g),
                  delta = g.mode === "Nghịch" ? g.target - n : n - g.milestone;
                return (
                  <tr
                    key={g.id}
                    className={g.id === selected?.id ? "kg-on" : ""}
                    onClick={() => open(g.id)}
                  >
                    <td>
                      <button
                        className="kg-entry"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (["home", "mine", "reports"].includes(page)) {
                            go({ pick: g.id });
                            window.scrollTo(0, 0);
                          } else open(g.id);
                        }}
                      >
                        {g.locked && <LockKeyhole />}
                        {g.title}
                      </button>
                      <small>
                        {people[g.owner].name} · {g.type}
                      </small>
                      <Quick g={g} d={d} />
                    </td>
                    {page === "reports" ? (
                      <>
                        <td>{groupName(g)}</td>
                        <td>{g.mode}</td>
                      </>
                    ) : (
                      <td>
                        {g.weight}
                        {page === "score" && (
                          <small>
                            {g.mode} · {Math.round(g.weight * s) / 100} điểm
                          </small>
                        )}
                      </td>
                    )}
                    <td>
                      <Inline g={g} d={d}>
                        {measured(m, g) ? amount(n, g.unit) : "—"} /{" "}
                        {amount(g.target, g.unit)}
                      </Inline>
                    </td>
                    <td>
                      <progress max={100} value={Math.min(100, s)} /> {s}%
                    </td>
                    <td>
                      {page === "review" ? (
                        <mark>
                          {g.locked
                            ? "Đã khóa"
                            : g.review
                              ? "Đã nhận xét"
                              : g.self
                                ? "Đã tự đánh giá"
                                : "Chờ đánh giá"}
                        </mark>
                      ) : g.locked || g.requires.length || !measured(m, g) ? (
                        <Risk g={g} d={d} />
                      ) : (
                        <mark className={behind(m, g) ? "warn" : ""}>
                          {delta === 0
                            ? "Đúng mốc"
                            : (delta > 0 ? "+" : "") + amount(delta, g.unit)}
                        </mark>
                      )}
                    </td>
                    <td>
                      <button
                        className="kg-link"
                        onClick={(e) => {
                          e.stopPropagation();
                          open(
                            g.id,
                            g.locked || !canSee(user, g.owner)
                              ? ""
                              : page === "review"
                                ? g.owner === user
                                  ? "self"
                                  : "review"
                                : page === "checkin" &&
                                    !g.split &&
                                    g.id !== "CTM-1"
                                  ? "checkin"
                                  : page === "score" && advanced
                                    ? "rule"
                                    : "",
                          );
                        }}
                      >
                        {g.locked || !canSee(user, g.owner)
                          ? "Chi tiết"
                          : page === "review"
                            ? g.owner === user
                              ? "Tự đánh giá"
                              : "Đánh giá"
                            : page === "checkin" && !g.split && g.id !== "CTM-1"
                              ? "Cập nhật"
                              : page === "score" && advanced
                                ? "Quy tắc"
                                : "Chi tiết"}{" "}
                        <ArrowUpRight />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Columns>
        ) : (
          <Empty />
        )}
        <Pager d={d} n={rows.length} />
      </section>
      {page === "reports" && rows.length > 0 && <Heat d={d} rows={scope} />}
      {page === "checkin" && (
        <section className="kg-card">
          <h2>Nhật ký cập nhật</h2>
          {timeline(
            m,
            rows.map((x) => x.id),
          )}
        </section>
      )}
      {page === "reports" && (
        <section className="kg-card">
          <h2>
            <ShieldCheck /> Nguồn số liệu · Workflow
          </h2>
          {m.credits
            .filter((c) => rows.some((g) => g.id === c.goal))
            .map((c) => (
              <button
                className="kg-line"
                key={c.job}
                onClick={() => open(c.goal)}
              >
                {c.job} → {c.goal}
                <b>+{c.qty}</b>
              </button>
            ))}
          {!m.credits.some((c) => rows.some((g) => g.id === c.goal)) && (
            <Empty text="Chưa có phiếu được nghiệm thu trong phạm vi này." />
          )}
        </section>
      )}
    </>
  );
}
