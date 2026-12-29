import { useState, useMemo } from "react";
import { goalUrl } from "./studioLinks";
import {
  ChevronDown,
  Columns3,
  Copy,
  Download,
  Ellipsis,
  Eye,
  EyeOff,
  Filter,
  LayoutGrid,
  List,
  Minus,
  Network,
  PanelLeftOpen,
  Plus,
  Settings2,
  Upload,
} from "lucide-react";
import {
  blank,
  calculate,
  fold,
  orgs,
  staff,
  types,
  who,
  year,
  periodName,
  type Goal,
  type Snapshot,
} from "./logic/model";
import { Confirm, Icon, Modal, ObjectPane, Pop, Query } from "./ui";
import { inScope, tiers } from "./Selectors";
import {
  Customize,
  Filters,
  matches,
  Table,
  type ViewData,
  type Conditions,
} from "./Display";
import { Editor } from "./Editor";
import { Diagram } from "./Diagram";
import { Strategy } from "./Strategy";
import { PeriodPicker } from "./PeriodPicker";
import type { Save } from "./Frame";
const modes = ["Sơ đồ", "Danh sách mục tiêu", "Bản đồ chiến lược"];
const views = ["diagram", "list", "map"];
const methodNames = ["OKR", "BSC", "KPI", "MBO"];
type Dates = Pick<Goal, "period" | "start" | "end">;
export function Workspace({
  s,
  save,
  go,
  notify,
}: {
  s: Snapshot;
  save: Save;
  go: (k: string) => void;
  notify: (s: string) => void;
}) {
  const [params] = useState(() => new URLSearchParams(location.search));
  const [mode, show] = useState(() => {
    const i = views.indexOf(params.get("view") || "");
    return i === -1 ? 2 : i;
  });
  const [owner, assign] = useState(
    [...orgs, ...staff].find((x) => x.id === params.get("owner"))?.id || "ct",
  );
  const [unit, setUnit] = useState(owner.startsWith("NV") ? "ct" : owner);
  const [level, tier] = useState(
      ["0", "1", "2"].includes(params.get("level") || "")
        ? Number(params.get("level"))
        : 2,
    ),
    [q, search] = useState(params.get("q") || ""),
    [kinds, pick] = useState<string[]>(
      methodNames.filter((t) => params.getAll("type").includes(t)),
    );
  const [yearFilter, period] = useState(params.get("year") ?? ""),
    [dates, setDates] = useState<Dates>({
      period: "Tùy chọn",
      start: params.get("start") || "",
      end: params.get("end") || "",
    });
  const [hidden, hide] = useState(() => window.innerWidth < 900),
    [collapsed, collapse] = useState<string[]>([]),
    [relations, connect] = useState(true),
    [drawer, filter] = useState(false),
    [conditions, apply] = useState<Conditions>(() =>
      Object.fromEntries(
        Array.from(params.entries())
          .filter(([k]) => /^f[0-7]$/.test(k))
          .map(([k, v]) => [k[1], v]),
      ),
    );
  const [menu, pop] = useState(""),
    [dialog, open] = useState(""),
    [editing, edit] = useState<Goal>(),
    [remove, ask] = useState<string[]>([]),
    [copyUrl, copy] = useState("");
  const personal = owner.startsWith("NV"),
    map = mode === 2,
    list = mode === 1,
    scope = map ? unit : owner;
  const results = useMemo(() => calculate(s.goals), [s.goals]);
  const base = inScope(s.goals, scope, level),
    lookup = new Map(base.map((x) => [x.id, x]));
  function test(x: Goal) {
    if (
      yearFilter === "custom"
        ? x.end < dates.start || x.start > dates.end
        : yearFilter &&
          (x.end < yearFilter + "-01-01" || x.start > yearFilter + "-12-31")
    )
      return false;
    if (map && (x.type !== "BSC" || x.metric)) return false;
    if (
      !map &&
      kinds.length &&
      !kinds.includes(x.metric ? lookup.get(x.parent)?.type || x.type : x.type)
    )
      return false;
    return (
      (!list || matches(x, results.get(x.id)!, conditions)) &&
      (mode === 0 || fold(x.name + " " + x.code).includes(fold(q)))
    );
  }
  const ids = new Set(base.filter(test).map((x) => x.id));
  if (list)
    for (const id of ids) {
      const p = lookup.get(id)?.parent;
      if (p && lookup.has(p)) ids.add(p);
    }
  if (map && q)
    for (const x of base)
      if (x.metric && fold(x.name + " " + x.code).includes(fold(q))) {
        const p = lookup.get(x.parent);
        if (p?.type === "BSC") ids.add(p.id);
      }
  const rows = base.filter((x) => ids.has(x.id));
  const clear = () => pop("");
  const select = (v: string) => {
    assign(v);
    if (!v.startsWith("NV")) setUnit(v);
    collapse([]);
    if (window.innerWidth < 900) hide(true);
  };
  const view: ViewData = {
    rows,
    results,
    collapsed,
    toggle: (id) =>
      collapse(
        collapsed.includes(id)
          ? collapsed.filter((x) => x !== id)
          : [...collapsed, id],
      ),
    edit,
    go,
    remove: ask,
  };
  const create = (face?: number) =>
    edit(
      face === undefined
        ? blank("MBO", scope, s.user)
        : { ...blank("BSC", unit, s.user), face },
    );
  const more = (key: string) => pop(menu === key ? "" : key);
  const time = (
    <select
      aria-label="Kỳ thực hiện"
      value={yearFilter}
      onChange={(e) => {
        if (e.target.value === "custom") {
          clear();
          open("date");
        } else period(e.target.value);
      }}
    >
      <option value="">Tất cả các kỳ</option>
      {[year() + 1, year(), year() - 1].map((y) => (
        <option key={y} value={y}>
          Năm {y}
        </option>
      ))}
      <option value="custom">
        {yearFilter === "custom" ? periodName(dates) : "Tùy chọn"}
      </option>
    </select>
  );
  async function share() {
    const u = goalUrl();
    u.search = new URLSearchParams({
      ...Object.fromEntries(u.searchParams),
      owner,
      view: "list",
      level: String(level),
      q,
      year: yearFilter,
      start: dates.start,
      end: dates.end,
    }).toString();
    kinds.forEach((t) => u.searchParams.append("type", t));
    Object.entries(conditions).forEach(([k, v]) =>
      u.searchParams.set("f" + k, v),
    );
    try {
      await navigator.clipboard.writeText(u.href);
      notify("Đã sao chép liên kết nhúng");
    } catch {
      copy(u.href);
    }
  }
  const count = Object.keys(conditions).length;
  return (
    <>
      <div className="gtitle">
        <div>
          <h1>{modes[mode]}</h1>
          <small>
            {who(scope)} · {rows.filter((x) => !x.metric).length} mục tiêu
            {yearFilter
              ? " · " +
                (yearFilter === "custom"
                  ? periodName(dates)
                  : "Năm " + yearFilter)
              : ""}
          </small>
        </div>
        <div className="gmode">
          {[Network, List, LayoutGrid].map((I, i) => (
            <Icon
              key={i}
              label={modes[i]}
              aria-pressed={i === mode}
              className={i === mode ? "chosen" : ""}
              onClick={() => {
                show(i);
                clear();
              }}
            >
              <I />
            </Icon>
          ))}
        </div>
        {map && (
          <button
            className="gcust"
            aria-label="Tùy chỉnh"
            onClick={() => open("display")}
          >
            <Settings2 />
            <span>Tùy chỉnh</span>
          </button>
        )}
        <div className="ganchor gadd">
          <button className="primary" onClick={() => create()}>
            <Plus />
            Thêm mục tiêu
          </button>
          <Icon
            label="Thêm tùy chọn"
            className="primary"
            onClick={() => more("add")}
          >
            <ChevronDown />
          </Icon>
          {menu === "add" && (
            <Pop close={clear}>
              <button onClick={() => go("import")}>
                <Upload />
                Nhập khẩu
              </button>
            </Pop>
          )}
        </div>
      </div>
      <div className="gbar">
        {!map && (
          <>
            <div className="gmode">
              {["Tổ chức", "Nhân viên"].map((t, i) => (
                <button
                  key={t}
                  className={personal === !!i ? "chosen" : ""}
                  onClick={() => {
                    select(i ? s.user : unit);
                    hide(false);
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            {mode === 0 && time}
            <div className="ganchor">
              <button aria-label="Loại mục tiêu" onClick={() => more("types")}>
                {kinds.length ? kinds.join(", ") : "Loại mục tiêu"}
                <ChevronDown />
              </button>
              {menu === "types" && (
                <Pop cls="left" close={clear}>
                  {["Tất cả", ...methodNames].map((t, i) => (
                    <label key={t}>
                      <input
                        type="checkbox"
                        checked={i ? kinds.includes(t) : !kinds.length}
                        onChange={() => {
                          const a = !i
                            ? []
                            : kinds.includes(t)
                              ? kinds.filter((x) => x !== t)
                              : [...kinds, t];
                          pick(a.length === types.length ? [] : a);
                        }}
                      />
                      {t}
                    </label>
                  ))}
                </Pop>
              )}
            </div>
            <div className="gpair">
              <Icon label="Mở rộng tất cả" onClick={() => collapse([])}>
                <Plus />
              </Icon>
              <Icon
                label="Thu gọn tất cả"
                onClick={() => collapse(["root", ...rows.map((x) => x.id)])}
              >
                <Minus />
              </Icon>
            </div>
          </>
        )}
        {mode !== 0 && (
          <>
            <Query hint="Tìm kiếm mục tiêu/chỉ tiêu" q={q} set={search} />
            <div className="ganchor">
              <Icon label="Bộ lọc" onClick={() => more("scope")}>
                <Ellipsis />
              </Icon>
              {menu === "scope" && (
                <Pop close={clear} cls={"gcriteria" + (map ? " left" : "")}>
                  <h3>Bộ lọc</h3>
                  {map && (
                    <label>
                      Đơn vị
                      <select
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                      >
                        {orgs.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    Cấp hiển thị
                    <select
                      value={level}
                      onChange={(e) => tier(+e.target.value)}
                    >
                      {tiers.map((x, i) => (
                        <option key={i} value={i}>
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>Kỳ thực hiện{time}</label>
                  {yearFilter === "custom" && (
                    <button
                      onClick={() => {
                        open("date");
                        clear();
                      }}
                    >
                      Đổi khoảng ngày
                    </button>
                  )}
                  {list && (
                    <button onClick={() => go("sort")}>
                      Sắp xếp <ChevronDown />
                    </button>
                  )}
                </Pop>
              )}
            </div>
          </>
        )}
        {list && (
          <div className="gpair">
            <Icon
              className={drawer || count ? "chosen" : ""}
              label="Lọc"
              onClick={() => filter(!drawer)}
            >
              <Filter />
              {count || null}
            </Icon>
            <Icon label="Xuất khẩu" onClick={() => go("export")}>
              <Download />
            </Icon>
            <Icon label="Sao chép liên kết nhúng" onClick={share}>
              <Copy />
            </Icon>
            <Icon label="Tùy chỉnh cột" onClick={() => open("display")}>
              <Columns3 />
            </Icon>
          </div>
        )}
        {map && (
          <button className="grel" onClick={() => connect(!relations)}>
            {relations ? <EyeOff /> : <Eye />}
            {relations ? "Ẩn" : "Hiện"} mối quan hệ bổ trợ
          </button>
        )}
      </div>
      <div className={"gwork " + views[mode]}>
        {!map &&
          (hidden ? (
            <Icon label="Hiện đối tượng" onClick={() => hide(false)}>
              <PanelLeftOpen />
            </Icon>
          ) : (
            <ObjectPane
              key={String(personal)}
              user={s.user}
              owner={owner}
              choose={select}
              hide={() => hide(true)}
              personal={personal}
            />
          ))}
        {list && <Table view={view} cols={s.pref.cols} />}
        {map && (
          <Strategy s={s} view={view} relations={relations} create={create} />
        )}
        {mode === 0 && (
          <Diagram owner={owner} view={view} reveal={() => hide(false)} />
        )}
        {list && drawer && (
          <Filters
            s={s}
            c={conditions}
            set={apply}
            results={results}
            close={() => filter(false)}
          />
        )}
      </div>
      {dialog === "display" && (
        <Customize s={s} card={map} save={save} close={() => open("")} />
      )}
      {dialog === "date" && (
        <PeriodPicker
          value={dates}
          close={() => open("")}
          choose={(v) => {
            setDates(v);
            period("custom");
          }}
        />
      )}
      {editing && (
        <Editor
          s={s}
          goals={s.goals}
          initial={editing}
          save={save}
          close={() => edit(undefined)}
          done={async (goals, files) => {
            await save({ op: "save", goals }, files);
            collapse([]);
            notify(
              "Đã lưu " +
                goals[0].name +
                (map && goals[0].type !== "BSC"
                  ? " · Xem trong Danh sách"
                  : ""),
            );
          }}
        />
      )}
      {!!remove.length && (
        <Confirm
          label="Xóa"
          text={
            "Xóa " +
            remove.length +
            " mục tiêu hoặc chỉ tiêu đã chọn và các KPI/KR trực thuộc?"
          }
          yes={() => {
            save({ op: "remove", ids: remove })
              .then(() => notify("Đã xóa"))
              .catch((e) => notify(e.message));
            ask([]);
          }}
          no={() => ask([])}
        />
      )}
      {copyUrl && (
        <Modal title="Sao chép liên kết nhúng" close={() => copy("")}>
          <input readOnly value={copyUrl} onFocus={(e) => e.target.select()} />
        </Modal>
      )}
    </>
  );
}
