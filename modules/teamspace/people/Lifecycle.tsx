import { useState } from "react";
import {
  ArrowRight,
  UserPlus,
  ClipboardCheck,
  BriefcaseBusiness,
  Handshake,
  Archive,
  FileSignature,
  Award,
  ArrowLeftRight,
  Users,
  Network,
} from "lucide-react";
import { Drawer } from "../Forms";
import { usePinned } from "../../../shared/ui/PersonImage";
import { proposalSeat } from "./navigation";
import { dt, useDesk } from "./Desk";
import type { Row } from "../logic/directory";
import { circleList } from "../logic/groups";
import { fold } from "../logic/model";
import { intakeStages, exitStages } from "../logic/people-data";
import { phaseOf, roster, skillState, staffing } from "../logic/workforce";

const stages = [
  ["intake", "Tiếp nhận", UserPlus, "#2775dc"],
  ["trial", "Thử việc", ClipboardCheck, "#d88a16"],
  ["working", "Chính thức", BriefcaseBusiness, "#079782"],
  ["handover", "Bàn giao", Handshake, "#9463de"],
  ["closed", "Đã nghỉ", Archive, "#6c7e93"],
] as const;
const tools = [
  stages[1],
  ["contracts", "Hợp đồng", FileSignature],
  ["transfer", "Điều chuyển", ArrowLeftRight],
  ["skills", "Năng lực", Award],
] as const;

function useRoster() {
  const { rows, d, params } = useDesk(),
    branch = params.get("branch"),
    org = params.get("org");
  return roster(rows, d).filter(
    (p) => (!branch || p.branch === branch) && (!org || p.org === org),
  );
}

export function LifeTools() {
  const { go } = useDesk();
  return (
    <div className="pp-bar life-tools" aria-label="Nghiệp vụ nhân sự">
      {tools.map(([key, name, Icon]) => (
        <button key={key} className="ts-btn" onClick={() => go({ life: key })}>
          <Icon size={16} />
          {name}
        </button>
      ))}
    </div>
  );
}

export function DispatchLink({
  team,
  person,
  skill,
}: {
  team?: string;
  person?: string;
  skill?: string;
}) {
  const { link, demo, params } = useDesk();
  const query = new URLSearchParams({
    tab: "work",
    view: "new",
    unit: "dispatch",
  });
  if (team) query.set("suggestTeam", team);
  if (person) query.set("suggestPerson", person);
  if (skill) query.set("suggestSkill", skill);
  return demo || params.has("sample") ? null : (
    <a className="pp-link" href={link("workflow") + "?" + query}>
      Điều phối tại Workflow ↗
    </a>
  );
}

export function Lifecycle() {
  const { go, today, params } = useDesk(),
    people = useRoster(),
    states = people.map((p) => phaseOf(p, today));
  return (
    <section className="pp-box life" aria-label="Vòng đời nhân sự">
      <div className="pp-bar">
        <Network size={18} />
        <h3 className="pp-grow">Vòng đời nhân sự</h3>
        <small>
          {[
            params.get("branch"),
            params.get("org"),
            people.length + " hồ sơ",
            dt(today),
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </div>
      <div className="life-lane">
        {stages.map(([key, name, Icon, color], i) => {
          const count = states.filter((s) => s === key).length;
          return (
            <button
              key={key}
              data-phase={key}
              style={{ borderTopColor: color }}
              onClick={() => go({ life: key })}
            >
              <Icon size={19} color={color} />
              <strong>{count}</strong>
              <span>{name}</span>
              {i < stages.length - 1 && <ArrowRight aria-hidden size={16} />}
            </button>
          );
        })}
      </div>
      <div className="pp-bar life-jumps">
        <button
          className="pp-link"
          onClick={() => go({ tab: "groups", life: "capacity" })}
        >
          Định biên nhóm
        </button>
        <button
          className="pp-link"
          onClick={() => go({ tab: "proposals", box: "4" })}
        >
          Phê duyệt & Đề xuất
        </button>
        {tools.slice(1).map(([life, name]) => (
          <button className="pp-link" key={life} onClick={() => go({ life })}>
            {name}
          </button>
        ))}
        <span className="pp-grow" />
        <DispatchLink />
      </div>
    </section>
  );
}

function Capacity() {
  const { rows, d, save, error, go, role, params, book } = useDesk(),
    groups = circleList(d),
    people = roster(rows, d);
  const pinned = usePinned();
  const sender = proposalSeat(role, params.get("seat") || pinned, book.staff);
  const canPropose = people.some((p) => p.active && p.id === sender);
  const [targets, set] = useState<Record<string, number>>(d.teamTargets ?? {}),
    [busy, wait] = useState(false);
  const dirty = groups.some((g) => targets[g.id] !== d.teamTargets?.[g.id]);
  function close() {
    go({ life: "" });
  }
  return (
    <Drawer
      title="Định biên theo nhóm"
      dirty={dirty}
      close={() => {
        if (!busy) close();
      }}
      error={error}
    >
      <form
        className="ts-body life-content"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!dirty || busy) return;
          wait(true);
          try {
            if (await save("", { kind: "capacity", targets })) close();
          } finally {
            wait(false);
          }
        }}
      >
        <p>
          Đếm người đang làm trong từng nhóm. Một người có thể thuộc nhiều nhóm.
          Để trống khi chưa có chỉ tiêu.
        </p>
        {groups.map((g) => {
          const target = targets[g.id],
            { count, gap } = staffing(people, g, target);
          return (
            <div className="life-target" key={g.id}>
              <div>
                <button
                  type="button"
                  className="pp-link"
                  disabled={dirty || busy}
                  onClick={() => go({ tab: "list", circle: g.id, metric: "1" })}
                >
                  {g.name}
                </button>
                <small>
                  {count} đang làm ·{" "}
                  {gap === undefined
                    ? "Chưa đặt"
                    : gap > 0
                      ? "Thiếu " + gap
                      : gap < 0
                        ? "Dư " + -gap
                        : "Đủ người"}
                </small>
                {canPropose && gap !== undefined && gap > 0 && !dirty && (
                  <button
                    className="pp-link"
                    type="button"
                    onClick={() =>
                      go({ tab: "proposals", proposal: "new", fromTeam: g.id })
                    }
                  >
                    Đề xuất bổ sung
                  </button>
                )}
              </div>
              <label>
                Chỉ tiêu
                <input
                  type="number"
                  aria-label={"Chỉ tiêu " + g.name}
                  min="0"
                  step="1"
                  placeholder="—"
                  value={target ?? ""}
                  onChange={(e) => {
                    const next = { ...targets };
                    if (e.target.value === "") delete next[g.id];
                    else next[g.id] = Number(e.target.value);
                    set(next);
                  }}
                />
              </label>
            </div>
          );
        })}
        {dirty && <small>Lưu để mở danh sách thành viên theo nhóm.</small>}
        <button className="ts-btn ts-main" disabled={busy || !dirty}>
          <Users size={16} />
          Lưu định biên
        </button>
      </form>
    </Drawer>
  );
}

function contractStatus(p: Row) {
  if (!p.contract) return "Chưa có hợp đồng hiệu lực";
  if (p.due === undefined) return "Không xác định thời hạn";
  return (
    (p.due < 0
      ? "Quá hạn " + -p.due + " ngày"
      : p.due === 0
        ? "Hết hạn hôm nay"
        : "Còn " + p.due + " ngày") +
    " · " +
    dt(p.contract.end)
  );
}

function LifeRows({ mode, title }: { mode: string; title: string }) {
  const { go, open, today, edit, error, rows, params } = useDesk(),
    people = useRoster();
  const [q, search] = useState(""),
    [skill, pick] = useState(""),
    [filter, set] = useState("");
  const courses = [
    ...new Set(
      people
        .filter((p) => p.active)
        .flatMap((p) => p.info.courses.map((c) => c.name)),
    ),
  ].sort((a, b) => a.localeCompare(b, "vi"));
  const isSkill = mode === "skills",
    isTransfer = mode === "transfer",
    isContract = mode === "contracts";
  const activeMode = isSkill || isTransfer || isContract;
  const records = (p: Row) =>
    p.info.courses.filter(
      (c) =>
        (!skill || skill === c.name) &&
        (!filter || skillState(c, today) === filter),
    );
  const selected = people
    .filter((p) => (activeMode ? p.active : phaseOf(p, today) === mode))
    .filter((p) => {
      if (isSkill && (skill || filter))
        return filter === "none" ? !p.info.courses.length : !!records(p).length;
      if (isContract && filter)
        return filter === "missing"
          ? !p.contract
          : p.due !== undefined &&
              (filter === "expired" ? p.due < 0 : p.due >= 0 && p.due <= 30);
      if (isTransfer && filter)
        return p.info.orders.some(
          (o) => o.kind === "Điều chuyển" && o.on > today,
        );
      return true;
    })
    .filter((p) =>
      fold([p.name, p.id, p.title, p.department].join(" ")).includes(
        fold(q.trim()),
      ),
    );
  if (isContract || mode === "trial")
    selected.sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity));
  return (
    <Drawer
      title={title}
      dirty={false}
      close={() => go({ life: "" })}
      error={error}
    >
      <div className="ts-body life-content">
        <div className="pp-bar">
          <input
            className="pp-grow"
            aria-label="Tìm hồ sơ vòng đời"
            value={q}
            placeholder="Tìm tên, mã, chức danh…"
            onChange={(e) => search(e.target.value)}
          />
          {isSkill && (
            <select
              aria-label="Kỹ năng"
              value={skill}
              onChange={(e) => {
                pick(e.target.value);
                if (filter === "none") set("");
              }}
            >
              <option value="">Tất cả kỹ năng</option>
              {courses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
          {activeMode && (
            <select
              aria-label="Lọc tình trạng"
              value={filter}
              onChange={(e) => {
                set(e.target.value);
                if (e.target.value === "none") pick("");
              }}
            >
              <option value="">Tất cả</option>
              {isSkill ? (
                <>
                  <option>Đạt</option>
                  <option>Đang học</option>
                  <option>Hết hạn</option>
                  <option>Chưa đến ngày</option>
                  <option value="none">Chưa ghi nhận</option>
                </>
              ) : isTransfer ? (
                <option value="future">Sắp điều chuyển</option>
              ) : (
                <>
                  <option value="soon">Hết hạn trong 30 ngày</option>
                  <option value="expired">Đã hết hạn</option>
                  <option value="missing">Chưa có hợp đồng hiệu lực</option>
                </>
              )}
            </select>
          )}
        </div>
        <small>
          {[
            selected.length + " hồ sơ",
            activeMode ? "Đang làm việc" : "",
            params.get("branch"),
            params.get("org"),
            dt(today),
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
        {isSkill && (
          <small>
            Đạt khi hoàn thành 100% và còn hiệu lực. Mở hồ sơ để xem chứng chỉ.
          </small>
        )}
        {isSkill && courses.length > 0 && selected.length > 0 && (
          <details className="life-matrix">
            <summary>Ma trận năng lực</summary>
            <div className="life-grid">
              <table>
                <thead>
                  <tr>
                    <th>Nhân viên</th>
                    {(skill ? [skill] : courses).map((name) => (
                      <th key={name}>{name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {selected.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">
                        <button
                          className="pp-link"
                          onClick={() => open(p.id, 6)}
                        >
                          {p.name}
                        </button>
                      </th>
                      {(skill ? [skill] : courses).map((name) => {
                        const states = p.info.courses
                          .filter((c) => c.name === name)
                          .map((c) => skillState(c, today));
                        const state = (
                          [
                            "Đạt",
                            "Đang học",
                            "Chưa đến ngày",
                            "Hết hạn",
                          ] as const
                        ).find((s) => states.includes(s));
                        return (
                          <td key={name} data-valid={state === "Đạt"}>
                            {state || "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
        {selected.map((p) => {
          const id = p.id,
            order = p.info.orders
              .filter((o) => o.kind === "Điều chuyển")
              .at(-1),
            supervisor = rows.find((r) => r.id === p.manager)?.name;
          const panel = isSkill
            ? 6
            : isTransfer
              ? 2
              : isContract
                ? 1
                : mode === "working"
                  ? 0
                  : 9;
          return (
            <article key={id} className="life-person">
              <button className="pp-link" onClick={() => open(id, panel)}>
                {p.name} ↗
              </button>
              <small>
                {p.title} · {p.department} · {p.branch}
              </small>
              {mode === "intake" && (
                <span>
                  {intakeStages[p.info.stage]} · {p.missing.length} giấy tờ còn
                  thiếu
                </span>
              )}
              {(mode === "trial" || isContract) && (
                <span>
                  {[p.contract?.kind, contractStatus(p)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              )}
              {mode === "trial" && (
                <span>
                  {p.info.standard?.evaluation || "Chưa đánh giá"} ·{" "}
                  {supervisor || "Chưa có quản lý"}
                </span>
              )}
              {(mode === "working" || isTransfer) && (
                <span>Quản lý · {supervisor || "Chưa chỉ định"}</span>
              )}
              {isTransfer && order && (
                <span>
                  {order.on > today ? "Sắp chuyển" : "Đã chuyển"} ·{" "}
                  {order.to.department} · {dt(order.on)}
                </span>
              )}
              {p.quit && (
                <span>
                  {exitStages[p.info.exit]} · Nghỉ từ {dt(p.quit.on)} ·{" "}
                  {p.debt.length} mục đang giữ
                </span>
              )}
              {isSkill &&
                (p.info.courses.length ? (
                  records(p).map((c, i) => (
                    <span key={i}>
                      {c.name} · {skillState(c, today)} · {c.percent}%{" "}
                      {c.end && " · Đến " + dt(c.end)}
                    </span>
                  ))
                ) : (
                  <span>Chưa ghi nhận kỹ năng</span>
                ))}
              <div className="pp-bar">
                {mode === "trial" && (
                  <>
                    <button className="ts-btn" onClick={() => open(id, 9)}>
                      Đánh giá thử việc
                    </button>
                    <button className="pp-link" onClick={() => open(id, 1)}>
                      Hợp đồng
                    </button>
                  </>
                )}
                {(mode === "intake" || mode === "trial") &&
                  p.info.stage < 6 && (
                    <button
                      className="ts-btn"
                      onClick={() => edit({ id, action: "stage" })}
                    >
                      {p.info.stage === 5 ? "Xét chính thức" : "Tiếp nhận"}
                    </button>
                  )}
                {mode === "handover" && p.info.exit < 4 && (
                  <button
                    className="ts-btn"
                    onClick={() => edit({ id, action: "quit" })}
                  >
                    Xử lý bàn giao
                  </button>
                )}
                {isContract && !p.quit && (
                  <button
                    className="ts-btn"
                    onClick={() =>
                      edit({
                        id,
                        action: "contract",
                        kind: p.contract?.end ? "Gia hạn" : "Xác định thời hạn",
                      })
                    }
                  >
                    {p.contract?.end ? "Gia hạn" : "Thêm hợp đồng"}
                  </button>
                )}
                {(isTransfer || mode === "working") && !p.quit && (
                  <button
                    className="ts-btn"
                    onClick={() =>
                      edit({ id, action: "order", kind: "Điều chuyển" })
                    }
                  >
                    Điều chuyển
                  </button>
                )}
                {isSkill && !p.quit && (
                  <button
                    className="ts-btn"
                    onClick={() => edit({ id, action: "course" })}
                  >
                    Thêm đào tạo
                  </button>
                )}
              </div>
            </article>
          );
        })}
        {!selected.length && <p>Không có hồ sơ phù hợp.</p>}
      </div>
    </Drawer>
  );
}

export function LifePanel() {
  const { params } = useDesk(),
    mode = params.get("life");
  if (mode === "capacity") return <Capacity />;
  const found = [...stages, ...tools].find(([k]) => k === mode);
  return found ? (
    <LifeRows key={found[0]} mode={found[0]} title={found[1]} />
  ) : null;
}
