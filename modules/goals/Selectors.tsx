import { useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { Icon, Modal, Pop, Query, Sortable, Confirm } from "./ui";
import {
  date,
  faces,
  fold,
  initialUnits,
  nf,
  orgs,
  periodName,
  target,
  who,
  type Goal,
} from "./logic/model";
import type { Save } from "./Frame";

export const tiers = [
  "Chỉ hiển thị mục tiêu thuộc đơn vị",
  "Hiển thị mục tiêu con cấp một",
  "Hiển thị tất cả các cấp mục tiêu",
];
export function inScope(all: Goal[], owner: string, level: number) {
  const roots = new Set(
    all
      .filter((x) => x.owner === owner || (level === 2 && owner === "ct"))
      .map((x) => x.id),
  );
  if (level === 2 && owner !== "ct")
    for (const g of all) if (staffOrg(g.owner) === owner) roots.add(g.id);
  const ids = new Set(roots);
  for (let i = 0; i < (level === 2 ? all.length : level); i++) {
    const previous = new Set(ids);
    for (const x of all) if (previous.has(x.parent)) ids.add(x.id);
    if (previous.size === ids.size) break;
  }
  return all.filter((x) => ids.has(x.id) || (x.metric && ids.has(x.parent)));
}
import { staff } from "./logic/model";
const staffOrg = (id: string) => staff.find((p) => p.id === id)?.org;
export function Pick({
  label,
  items,
  value,
  choose,
  unit = false,
  tree = false,
}: {
  label: string;
  items: string[];
  value: string;
  choose: (v: string) => void;
  unit?: boolean;
  tree?: boolean;
}) {
  const [open, toggle] = useState(false),
    [q, search] = useState(""),
    [expanded, expand] = useState(true);
  const title = (id: string) => (unit ? id : who(id));
  const list = items.filter(
    (id) =>
      fold(title(id) + " " + id).includes(fold(q)) &&
      (!tree || expanded || q || id === "ct"),
  );
  return (
    <div className="ganchor gpick">
      <button
        className="grow"
        aria-label={label}
        onClick={() => {
          toggle(!open);
          search("");
        }}
      >
        {value ? title(value) : "Chọn " + label.toLowerCase()}
        <ChevronDown />
      </button>
      {open && (
        <Pop cls="left" close={() => toggle(false)}>
          <Query hint={"Tìm kiếm " + label.toLowerCase()} q={q} set={search} />
          {tree && (
            <button onClick={() => expand(!expanded)}>
              {expanded ? "− Thu gọn" : "+ Mở rộng"} đơn vị
            </button>
          )}
          {list.map((id) => (
            <button
              key={id}
              className={id === value ? "chosen" : ""}
              style={{ paddingLeft: tree && id !== "ct" ? 30 : 9 }}
              onClick={() => {
                choose(id);
                toggle(false);
              }}
            >
              {title(id)}
              {unit && initialUnits.includes(id) && <small>Mặc định</small>}
            </button>
          ))}
          {!list.length && <small>Không có dữ liệu</small>}
          <button
            className="text"
            onClick={() => {
              choose("");
              toggle(false);
            }}
          >
            Bỏ chọn
          </button>
        </Pop>
      )}
    </div>
  );
}
export function Units({
  items,
  save,
  close,
}: {
  items: string[];
  save: Save;
  close: () => void;
}) {
  const [list, set] = useState(items),
    [q, search] = useState(""),
    [name, change] = useState(""),
    [error, fail] = useState(""),
    [ask, confirm] = useState(false);
  const leave = () => (name || list !== items ? confirm(true) : close());
  function add() {
    if (!name.trim() || list.some((x) => fold(x) === fold(name))) {
      fail("Hãy nhập tên đơn vị mới, không trùng.");
      return;
    }
    set([...list, name.trim()]);
    search("");
    change("");
    fail("");
  }
  return (
    <Modal
      title="Quản lý đơn vị tính"
      close={leave}
      footer={
        <>
          <button onClick={leave}>Hủy</button>
          <button
            className="primary"
            onClick={() => {
              if (name.trim()) {
                add();
                return;
              }
              save({ op: "units", items: list })
                .then(close)
                .catch((e) => fail(e.message));
            }}
          >
            Lưu
          </button>
        </>
      }
    >
      <Query q={q} set={search} hint="Tìm kiếm đơn vị tính" />
      <Sortable
        list={list}
        set={set}
        match={(v) => fold(v).includes(fold(q))}
        render={(v, i) => (
          <>
            <span>{v}</span>
            {initialUnits.includes(v) ? (
              <small>Mặc định</small>
            ) : (
              <Icon
                label={"Xóa " + v}
                onClick={() => set(list.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Icon>
            )}
          </>
        )}
      />
      <div className="gline">
        <input
          placeholder="Tên đơn vị tính"
          maxLength={60}
          value={name}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") add();
          }}
        />
        <button className="text" onClick={add}>
          <Plus />
          Thêm mới đơn vị tính
        </button>
      </div>
      {error && <small role="alert">{error}</small>}
      {ask && (
        <Confirm
          text="Bỏ các chỉnh sửa đơn vị tính?"
          no={() => confirm(false)}
          yes={close}
        />
      )}
    </Modal>
  );
}
export const samePeriod = (g: Goal, h: Goal) =>
  g.start === h.start && g.end === h.end;
export const total = (rows: Goal[]) =>
  rows.reduce((a, b) => a + (b.weight ?? 0), 0);
export function Weights({
  all,
  g,
  choose,
  close,
}: {
  all: Goal[];
  g: Goal;
  choose: (rows: Goal[]) => void;
  close: () => void;
}) {
  const [q, search] = useState(""),
    [level, tier] = useState(2),
    [updates, edit] = useState<Record<string, number | null>>({}),
    [ask, confirm] = useState(false);
  const leave = () => (Object.keys(updates).length ? confirm(true) : close());
  const rows = all
    .filter((h) => h.type !== "OKR" && h.owner === g.owner && samePeriod(g, h))
    .map((x) => (x.id in updates ? { ...x, weight: updates[x.id] } : x));
  const amount = total(rows),
    ok = rows.every(
      (x) => x.weight === null || (x.weight >= 0 && x.weight <= 100),
    );
  const shown = rows.filter(
    (x) =>
      fold(x.name + " " + x.code).includes(fold(q)) &&
      (level === 2 ||
        !x.parent ||
        (level === 1 && !all.find((a) => a.id === x.parent)?.parent)),
  );
  return (
    <Modal
      title="Trọng số mục tiêu"
      sub={who(g.owner) + " · " + periodName(g)}
      width={810}
      close={leave}
      footer={
        <>
          <button onClick={leave}>Hủy</button>
          <button
            className="primary"
            disabled={!ok}
            onClick={() => {
              choose(rows.filter((x) => x.id in updates));
              close();
            }}
          >
            Lưu
          </button>
        </>
      }
    >
      <p>
        Tỷ lệ hoàn thành chung của đối tượng được tính theo trọng số các mục
        tiêu thành phần trong cùng kỳ.
      </p>
      <div className="gratio">
        {rows.map((x, i) => (
          <i
            key={x.id}
            title={x.name + " · " + nf(x.weight) + "%"}
            style={{
              width: Math.max(0, x.weight ?? 0) + "%",
              background: "hsl(" + ((210 + i * 47) % 360) + " 66% 53%)",
            }}
          />
        ))}
      </div>
      <div className="gline">
        <Query q={q} set={search} hint="Tìm kiếm mục tiêu/chỉ tiêu" />
        <select
          aria-label="Cấp hiển thị"
          value={level}
          onChange={(e) => tier(+e.target.value)}
        >
          {tiers.map((x, i) => (
            <option key={x} value={i}>
              {x}
            </option>
          ))}
        </select>
      </div>
      <table className="gt">
        <thead>
          <tr>
            {[
              "Tên mục tiêu/chỉ tiêu",
              "Kỳ thực hiện",
              "Mục tiêu cần đạt",
              "Trọng số",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((x) => (
            <tr key={x.id}>
              <td>{x.name || "Mục tiêu mới"}</td>
              <td>{periodName(x)}</td>
              <td>{target(x)}</td>
              <td>
                <input
                  aria-label={"Trọng số " + x.name}
                  style={{ width: 92 }}
                  type="number"
                  min={0}
                  max={100}
                  value={x.weight ?? ""}
                  onChange={(e) =>
                    edit({
                      ...updates,
                      [x.id]: e.target.value === "" ? null : +e.target.value,
                    })
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3}>Tổng cộng · Cùng đối tượng và kỳ</th>
            <th>{nf(amount)}%</th>
          </tr>
        </tfoot>
      </table>
      {!ok ? (
        <small role="alert">Trọng số phải từ 0 đến 100.</small>
      ) : (
        amount !== 100 && (
          <small className="gwarn">Tổng trọng số khác 100%.</small>
        )
      )}
      {ask && (
        <Confirm
          text="Bỏ các trọng số đã chỉnh sửa?"
          yes={close}
          no={() => confirm(false)}
        />
      )}
    </Modal>
  );
}
export function Relations({
  list,
  value,
  title,
  choose,
  close,
  single = false,
}: {
  list: Goal[];
  value: string[];
  title: string;
  choose: (ids: string[]) => void;
  close: () => void;
  single?: boolean;
}) {
  const [q, search] = useState(""),
    [a, face] = useState(""),
    [b, unit] = useState(""),
    [c, period] = useState(""),
    [ids, set] = useState(value);
  const rows = list.filter(
    (x) =>
      fold(x.name + " " + x.code).includes(fold(q)) &&
      (!a || (x.type === "BSC" && faces[x.face] === a)) &&
      (!b || x.owner === b || staffOrg(x.owner) === b) &&
      (!c || periodName(x) === c),
  );
  return (
    <Modal
      title={title}
      width={980}
      close={close}
      footer={
        <>
          <span className="gpush">Đã chọn {ids.length}</span>
          <button onClick={close}>Hủy</button>
          <button
            className="primary"
            onClick={() => {
              choose(ids);
              close();
            }}
          >
            Chọn
          </button>
        </>
      }
    >
      <div className="gline">
        <Query q={q} set={search} hint="Tìm kiếm mục tiêu/chỉ tiêu" />
        <select
          aria-label="Viễn cảnh"
          value={a}
          onChange={(e) => face(e.target.value)}
        >
          <option value="">Tất cả viễn cảnh</option>
          {faces.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Đơn vị"
          value={b}
          onChange={(e) => unit(e.target.value)}
        >
          <option value="">Tất cả đơn vị</option>
          {orgs.map((x) => (
            <option value={x.id} key={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Kỳ thực hiện"
          value={c}
          onChange={(e) => period(e.target.value)}
        >
          <option value="">Tất cả các kỳ</option>
          {Array.from(new Set(list.map(periodName))).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <table className="gt">
        <thead>
          <tr>
            {[
              "",
              "Tên mục tiêu",
              "Viễn cảnh",
              "Đối tượng thực hiện",
              "Kỳ thực hiện",
              "Kiểu giá trị",
              "Mục tiêu cần đạt",
              "Đơn vị tính",
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td>
                <input
                  aria-label={x.name}
                  type="checkbox"
                  checked={ids.includes(x.id)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? single
                          ? [x.id]
                          : [...ids, x.id]
                        : ids.filter((v) => v !== x.id),
                    )
                  }
                />
              </td>
              <td>{x.name}</td>
              <td>{x.type === "BSC" ? faces[x.face] : "—"}</td>
              <td>{who(x.owner)}</td>
              <td title={date(x.start) + " – " + date(x.end)}>
                {periodName(x)}
              </td>
              <td>{x.measure}</td>
              <td>{target(x)}</td>
              <td>{x.unit}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>Không có dữ liệu</p>}
    </Modal>
  );
}
