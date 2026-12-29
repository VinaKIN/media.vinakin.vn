import { useState } from "react";
import {
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  GitFork,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import {
  cards,
  columns,
  date,
  faces,
  fold,
  layout,
  nf,
  orgs,
  periodName,
  staff,
  statuses,
  strategies,
  target,
  types,
  who,
  type Goal,
  type Result,
  type Snapshot,
  type Layout,
} from "./logic/model";
import { Gauge, Icon, Modal, Owner, Query, Sortable, Confirm } from "./ui";
import type { Save } from "./Frame";

export type ViewData = {
  rows: Goal[];
  results: Map<string, Result>;
  collapsed: string[];
  toggle: (k: string) => void;
  edit: (g: Goal) => void;
  go: (k: string) => void;
  remove: (ids: string[]) => void;
};
export function branches(rows: Goal[]) {
  const ids = new Set(rows.map((x) => x.id)),
    by = new Map<string, Goal[]>();
  for (const g of rows) {
    const key = ids.has(g.parent) ? g.parent : "";
    const a = by.get(key) ?? [];
    a.push(g);
    by.set(key, a);
  }
  return (id: string) => by.get(id) ?? [];
}
export function Actions({ g, view }: { g: Goal; view: ViewData }) {
  return (
    <div className="gactions">
      <Icon label={"Sửa " + g.name} onClick={() => view.edit(g)}>
        <Pencil />
      </Icon>
      <Icon label="Cập nhật kết quả" onClick={() => view.go("result")}>
        <ChartNoAxesCombined />
      </Icon>
      <Icon label={"Xóa " + g.name} onClick={() => view.remove([g.id])}>
        <Trash2 />
      </Icon>
    </div>
  );
}
export function Empty() {
  return (
    <div className="gempty">
      <svg viewBox="0 0 160 120" fill="none" aria-hidden>
        <ellipse cx="78" cy="108" rx="55" ry="6" fill="#dce5f6" />
        <path
          d="M48 85l-9 21m47-21 10 21"
          stroke="#6789c7"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="68" cy="61" r="43" fill="#8eb7fc" />
        <circle cx="74" cy="61" r="43" fill="#fff" stroke="#c9dcff" />
        <circle cx="74" cy="61" r="30" stroke="#3374e3" strokeWidth="10" />
        <circle cx="74" cy="61" r="13" fill="#3374e3" />
        <path
          d="M74 61l55-47"
          stroke="#173869"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M111 29l4-16 20-10-4 12 13 1-18 14z" fill="#ff9351" />
      </svg>
      Chưa có mục tiêu cần thực hiện
    </div>
  );
}
export const criteria = [
  "Trạng thái",
  "Chiến lược",
  "Phân loại",
  "Đối tượng thực hiện",
  "Kỳ thực hiện",
  "Mục tiêu cần đạt",
  "Kết quả thực hiện",
  "Đơn vị tính",
];
export type Conditions = Record<number, string>;
export function matches(g: Goal, r: Result, c: Conditions) {
  const values = [
    r.status,
    g.strategy || "Khác",
    g.type,
    g.owner,
    periodName(g),
    target(g),
    nf(r.value),
    g.unit || "—",
  ];
  return Object.entries(c).every(([i, v]) => !v || values[+i] === v);
}
export function Filters({
  s,
  results,
  c,
  set,
  close,
}: {
  s: Snapshot;
  results: Map<string, Result>;
  c: Conditions;
  set: (c: Conditions) => void;
  close: () => void;
}) {
  const [q, search] = useState("");
  const pick = (fn: (x: Goal) => string) => [...new Set(s.goals.map(fn))];
  const options = [
    statuses,
    [...strategies, "Khác"],
    [...types, "KR"],
    [...orgs, ...staff].map((x) => x.id),
    pick(periodName),
    pick(target),
    pick((x) => nf(results.get(x.id)!.value)),
    [...s.units, "—"],
  ];
  return (
    <aside className="gfilters">
      <div className="grow">
        <h3>Bộ lọc</h3>
        <Icon label="Đóng bộ lọc" onClick={close}>
          <X />
        </Icon>
      </div>
      <Query q={q} set={search} hint="Tìm kiếm điều kiện" />
      {criteria.map(
        (t, i) =>
          fold(t).includes(fold(q)) && (
            <section key={t}>
              <label>
                <input
                  type="checkbox"
                  checked={i in c}
                  onChange={(e) => {
                    const next = { ...c };
                    if (e.target.checked) next[i] = i === 0 ? statuses[0] : "";
                    else delete next[i];
                    set(next);
                  }}
                />
                {t}
              </label>
              {i in c && (
                <select
                  aria-label={t}
                  value={c[i]}
                  onChange={(e) => set({ ...c, [i]: e.target.value })}
                >
                  <option value="">Tất cả</option>
                  {options[i].map((v) => (
                    <option key={v} value={v}>
                      {i === 3 ? who(v) : v}
                    </option>
                  ))}
                </select>
              )}
            </section>
          ),
      )}
      <button className="text" onClick={() => set({})}>
        Xóa bộ lọc
      </button>
    </aside>
  );
}
export function Customize({
  s,
  save,
  card,
  close,
}: {
  s: Snapshot;
  save: Save;
  card: boolean;
  close: () => void;
}) {
  const initial = card ? (s.locked ?? s.pref.card) : s.pref.cols;
  const [items, set] = useState<Layout>(initial),
    [lock, toggle] = useState(!!s.locked),
    [q, search] = useState(""),
    [error, fail] = useState(""),
    [ask, confirm] = useState(false);
  const leave = () =>
    items !== initial || lock !== !!s.locked ? confirm(true) : close();
  const names = card ? cards : columns,
    disabled = card && s.user !== "NV01" && !!s.locked;
  return (
    <Modal
      title={card ? "Tùy chỉnh hiển thị thông tin thẻ" : "Tùy chỉnh cột"}
      sub={card ? "Chọn các trường bạn muốn hiển thị" : undefined}
      width={card ? 820 : 470}
      close={leave}
      footer={
        <>
          <button
            className="text gpush"
            disabled={disabled}
            onClick={() => set(layout(card))}
          >
            {card ? "Khôi phục mặc định" : "Mặc định"}
          </button>
          <button onClick={leave}>Hủy</button>
          <button
            className="primary"
            disabled={disabled}
            onClick={() =>
              save({ op: "display", card, layout: items, lock: card && lock })
                .then(close)
                .catch((e) => fail(e.message))
            }
          >
            Lưu
          </button>
        </>
      }
    >
      {card && (
        <div className="grow">
          <label
            className="gswitch"
            title="Khi khóa, thành viên không được tự đổi thiết lập hiển thị thẻ của mình."
          >
            <input
              type="checkbox"
              role="switch"
              disabled={s.user !== "NV01"}
              checked={lock}
              onChange={(e) => toggle(e.target.checked)}
            />
            Khóa thiết lập
          </label>
          {disabled && <small>Quản trị viên đã khóa thiết lập.</small>}
        </div>
      )}
      <div className={card ? "gcustom" : ""}>
        <div>
          {!card && <Query q={q} set={search} hint="Tìm kiếm cột" />}
          <Sortable
            list={items}
            set={(v) => {
              if (!disabled) set(v);
            }}
            match={(x) => fold(names[x.i]).includes(fold(q))}
            render={(x) => (
              <label>
                <input
                  type="checkbox"
                  disabled={x.i === 1 || disabled}
                  checked={x.on}
                  onChange={() =>
                    set(
                      items.map((z) => (z.i === x.i ? { ...z, on: !z.on } : z)),
                    )
                  }
                />
                {names[x.i]}
              </label>
            )}
          />
        </div>
        {card && (
          <div className="gpreview">
            <div className="gcard">
              {items.map(
                ({ i, on }) =>
                  on && (
                    <div key={i}>
                      {
                        [
                          <small key={0}>MT-01</small>,
                          <b key={1}>Mục tiêu mẫu</b>,
                          <div key={2}>
                            130 / 100 cái
                            <Gauge value={130} />
                          </div>,
                          <small key={3}>
                            <GitFork /> 2 mục tiêu con
                          </small>,
                          <Owner id={s.user} key={4} />,
                        ][i]
                      }
                    </div>
                  ),
              )}
            </div>
          </div>
        )}
      </div>
      {error && <small role="alert">{error}</small>}
      {ask && (
        <Confirm
          text="Bỏ các thay đổi hiển thị?"
          yes={close}
          no={() => confirm(false)}
        />
      )}
    </Modal>
  );
}
export function Table({ view, cols }: { view: ViewData; cols: Layout }) {
  const { rows, results, collapsed, toggle } = view,
    children = branches(rows);
  const [selected, select] = useState<string[]>([]);
  const visible: { g: Goal; depth: number }[] = [];
  function walk(parent: string, depth: number) {
    for (const g of children(parent)) {
      visible.push({ g, depth });
      if (!collapsed.includes(g.id)) walk(g.id, depth + 1);
    }
  }
  walk("", 0);
  const chosen = visible
    .map((x) => x.g.id)
    .filter((id) => selected.includes(id));
  const shown = cols.filter((x) => x.on);
  if (!rows.length) return <Empty />;
  return (
    <div className="glist">
      {!!chosen.length && (
        <div className="gselection">
          Đã chọn {chosen.length}
          <button className="danger" onClick={() => view.remove(chosen)}>
            Xóa
          </button>
          <button onClick={() => view.go("export")}>Xuất khẩu</button>
          <button className="text" onClick={() => select([])}>
            Bỏ chọn
          </button>
        </div>
      )}
      <div className="gscroll">
        <table className="gt">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả"
                  checked={chosen.length === visible.length}
                  onChange={(e) =>
                    select(e.target.checked ? visible.map((x) => x.g.id) : [])
                  }
                />
              </th>
              {shown.map((x) => (
                <th key={x.i}>{columns[x.i]}</th>
              ))}
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(({ g, depth }) => {
              const r = results.get(g.id)!;
              const name = (
                <div className="gname" style={{ paddingLeft: depth * 20 }}>
                  {children(g.id).length ? (
                    <Icon
                      label={
                        collapsed.includes(g.id) ? "Mở nhánh" : "Thu nhánh"
                      }
                      onClick={() => toggle(g.id)}
                    >
                      {collapsed.includes(g.id) ? (
                        <ChevronRight />
                      ) : (
                        <ChevronDown />
                      )}
                    </Icon>
                  ) : (
                    <span />
                  )}
                  <button className="text" onClick={() => view.go("detail")}>
                    {g.metric && g.type + " · "}
                    {g.name}
                  </button>
                </div>
              );
              const cells = [
                g.code,
                name,
                periodName(g),
                <Owner key="person" id={g.owner} />,
                who(g.creator),
                g.type,
                g.type === "BSC" ? faces[g.face] : "—",
                g.measure,
                target(g),
                nf(r.value),
                g.unit || "—",
                g.weight === null ? "—" : nf(g.weight) + "%",
                <Gauge key="bar" value={r.progress} />,
                r.status,
                "—",
                date(g.created),
              ];
              return (
                <tr
                  key={g.id}
                  className={chosen.includes(g.id) ? "selected" : ""}
                >
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Chọn " + g.name}
                      checked={chosen.includes(g.id)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, g.id]
                            : selected.filter((id) => id !== g.id),
                        )
                      }
                    />
                  </td>
                  {shown.map((x) => (
                    <td key={x.i}>{cells[x.i]}</td>
                  ))}
                  <td>
                    <Actions g={g} view={view} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
