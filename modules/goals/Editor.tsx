import { useState, useRef, useContext, type ReactNode } from "react";
import { InPortableStudio, goalUrl } from "./studioLinks";
import { downloadGoalFile } from "./studioStore";
import {
  CalendarDays,
  CircleHelp,
  Ellipsis,
  Paperclip,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import {
  blank,
  calculate,
  colors,
  faces,
  measures,
  methods,
  nf,
  orgs,
  periodName,
  staff,
  strategies,
  types,
  uid,
  validate,
  validFile,
  type Goal,
  type Kind,
  type Snapshot,
} from "./logic/model";
import { Confirm, Icon, Modal } from "./ui";
import { PeriodPicker } from "./PeriodPicker";
import {
  Pick,
  Relations,
  Weights,
  Units,
  total,
  samePeriod,
} from "./Selectors";
import type { Save } from "./Frame";
export const mergeGoals = (...groups: Goal[][]) =>
  Array.from(new Map(groups.flat().map((x) => [x.id, x])).values());
type Props = {
  s: Snapshot;
  initial: Goal;
  goals: Goal[];
  save: Save;
  done: (list: Goal[], files: Map<string, File>) => Promise<void>;
  close: () => void;
  nested?: boolean;
};
export function Editor({
  s,
  initial,
  goals,
  save,
  done,
  close,
  nested = false,
}: Props) {
  const portable = useContext(InPortableStudio);
  const [g, set] = useState(initial),
    [changes, change] = useState<Goal[]>([]),
    [files, attach] = useState(new Map<string, File>()),
    [active, open] = useState(""),
    [child, add] = useState<Goal>(),
    [errors, show] = useState<Record<string, string>>({}),
    [busy, pending] = useState(false),
    [personal, person] = useState(initial.owner.startsWith("NV")),
    [ask, confirm] = useState(false);
  const first = useRef(initial),
    top = useRef<HTMLDivElement>(null);
  const update = (v: Partial<Goal>) => {
    set({ ...g, ...v });
    show({});
  };
  const all = mergeGoals(goals, changes, [g]),
    kids = all.filter((x) => x.parent === g.id),
    okr = g.type === "OKR",
    bsc = g.type === "BSC",
    metric = g.metric,
    label = metric ? g.type : "mục tiêu";
  const find = (id: string) => all.find((x) => x.id === id),
    edit = goals.some((x) => x.id === g.id),
    measured = g.measure !== "Không đo",
    same = all.filter((x) => x.owner === g.owner && samePeriod(x, g));
  const title =
    (edit ? "Sửa " : "Thêm ") +
    (metric
      ? g.type === "KR"
        ? "kết quả then chốt (KRs)"
        : "chỉ số KPI"
      : "mục tiêu");
  const leave = () => {
    if (!busy) {
      if (first.current !== g || changes.length) confirm(true);
      else close();
    }
  };
  const hide = () => open("");
  function error(e: Record<string, string>) {
    show(e);
    requestAnimationFrame(() =>
      top.current
        ?.querySelector('[role="alert"]')
        ?.scrollIntoView({ block: "center" }),
    );
  }
  async function submit(more = false) {
    if (busy) return;
    const item = {
      ...g,
      name: g.name.trim(),
      code: g.code.trim() || g.type + "-" + g.id.slice(0, 8).toUpperCase(),
    };
    const rows = mergeGoals(all, [item]),
      e = validate(item, rows, s.units);
    if (Object.keys(e).length) {
      error(e);
      return;
    }
    for (const r of rows) {
      if (r.id === g.id || (nested && (r.id === g.parent || !r.code))) continue;
      const msg = Object.values(validate(r, rows, s.units))[0];
      if (msg) {
        error({ general: r.name + " · " + msg });
        return;
      }
    }
    try {
      calculate(rows);
    } catch (ex) {
      error({ parent: (ex as Error).message });
      return;
    }
    pending(true);
    try {
      const updates = [item, ...changes.filter((x) => x.id !== item.id)],
        used = new Set(updates.flatMap((x) => x.files.map((f) => f.id)));
      await done(updates, new Map([...files].filter(([id]) => used.has(id))));
      if (!more) {
        close();
        return;
      }
      const next = blank(
        g.type,
        nested ? find(g.parent)?.owner : "",
        s.user,
        metric,
      );
      if (nested) {
        next.parent = g.parent;
        next.start = g.start;
        next.end = g.end;
        next.period = g.period;
      }
      first.current = next;
      set(next);
      person(next.owner.startsWith("NV"));
      change([]);
      attach(new Map());
      show({});
      top.current?.scrollIntoView();
    } catch (ex) {
      error({ general: (ex as Error).message });
    } finally {
      pending(false);
    }
  }
  function field(
    name: string,
    key: string,
    body: ReactNode,
    span = 1,
    required = false,
    tip = "",
  ) {
    return (
      <div className={"gf span" + span}>
        <div className="glabel">
          {name}
          {required && <em> *</em>}{" "}
          {tip && (
            <span title={tip} data-tip={tip}>
              <CircleHelp />
            </span>
          )}
        </div>
        {body}
        {errors[key] && <small role="alert">{errors[key]}</small>}
      </div>
    );
  }
  const number = (key: "min" | "max" | "weight", placeholder: string) => (
    <input
      aria-label={placeholder}
      type="number"
      placeholder={placeholder}
      min={0}
      max={key === "weight" ? 100 : 1e15}
      step="any"
      value={g[key] ?? ""}
      onChange={(e) =>
        update({ [key]: e.target.value === "" ? null : +e.target.value })
      }
    />
  );
  const relation = (
    key: "links" | "supports" | "parent",
    name: string,
    locked = false,
  ) => {
    const ids = key === "parent" ? (g.parent ? [g.parent] : []) : g[key];
    return (
      <div className="gselected">
        {ids.map((id) => (
          <span key={id}>
            {find(id)?.name || "Mục tiêu đang tạo"}
            {!locked && (
              <Icon
                label="Bỏ chọn"
                onClick={() =>
                  update({
                    [key]: key === "parent" ? "" : ids.filter((x) => x !== id),
                  })
                }
              >
                <X />
              </Icon>
            )}
          </span>
        ))}
        {!locked && (
          <button className="text" onClick={() => open(key)}>
            <Plus />
            {name}
          </button>
        )}
      </div>
    );
  };
  function newChild(isMetric: boolean) {
    if (isMetric && !g.start) {
      error({ period: "Chưa chọn kỳ thực hiện" });
      return;
    }
    const x = blank(
      isMetric ? (okr ? "KR" : "KPI") : "MBO",
      g.owner,
      s.user,
      isMetric,
    );
    add({
      ...x,
      parent: g.id,
      period: g.period,
      start: g.start,
      end: g.end,
      rep: g.rep,
    });
  }
  function section(isMetric: boolean) {
    const name = isMetric ? (okr ? "KRs" : "KPIs") : "mục tiêu";
    return (
      <section className="gchild span3">
        <div className="grow">
          <b>
            {name === "KRs"
              ? "Kết quả then chốt (KRs)"
              : isMetric
                ? name
                : "Mục tiêu con"}
          </b>
          <button className="text" onClick={() => newChild(isMetric)}>
            <Plus />
            Thêm {name}
          </button>
        </div>
        {kids
          .filter((x) => x.metric === isMetric)
          .map((x) => (
            <div key={x.id} className="grow">
              <span>{x.name}</span>
              <small>{periodName(x)}</small>
              <Icon label={"Sửa " + x.name} onClick={() => add(x)}>
                <Pencil />
              </Icon>
              {!goals.some((h) => h.id === x.id) && (
                <Icon
                  label={"Bỏ " + x.name}
                  onClick={() => {
                    const ids = new Set([x.id, ...kidsOf(x.id)]);
                    change(changes.filter((z) => !ids.has(z.id)));
                  }}
                >
                  <X />
                </Icon>
              )}
            </div>
          ))}
      </section>
    );
  }
  function kidsOf(id: string) {
    return all.filter((h) => h.parent === id).map((h) => h.id);
  }
  function switchType(t: Kind) {
    if (t === g.type) return;
    update({
      type: t,
      face: 0,
      strategy: "",
      supports: [],
      measure: blank(t).measure,
      min: null,
      max: null,
      method: methods[0],
      unit: "",
      weight: t === "OKR" ? null : g.weight,
      links: [],
    });
  }
  const ids = staff.map((x) => x.id),
    orgIds = orgs.map((x) => x.id);
  const relLabel =
    active === "parent"
      ? "Chọn mục tiêu cha"
      : active === "supports"
        ? "Chọn mục tiêu bổ trợ"
        : "Chọn " + label + " liên kết";
  return (
    <Modal
      title={title}
      width={950}
      sub={
        metric
          ? "Mục tiêu: " + (find(g.parent)?.name || "Chưa đặt tên")
          : undefined
      }
      close={leave}
      footer={
        <>
          {busy && <small className="gpush">Đang lưu…</small>}
          <button disabled={busy} onClick={leave}>
            Hủy
          </button>
          <button disabled={busy} onClick={() => submit(true)}>
            Lưu &amp; thêm
          </button>
          <button className="primary" disabled={busy} onClick={() => submit()}>
            Lưu
          </button>
        </>
      }
    >
      <div className="gfields" ref={top}>
        {errors.general && (
          <div className="span3" role="alert">
            {errors.general}
          </div>
        )}
        {!metric &&
          field(
            "Loại mục tiêu",
            "type",
            <select
              aria-label="Loại mục tiêu"
              value={g.type}
              onChange={(e) => switchType(e.target.value as Kind)}
            >
              {types.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>,
            1,
            false,
            "Phân loại theo phương pháp quản trị mà doanh nghiệp áp dụng.",
          )}
        {bsc && (
          <>
            {field(
              "Viễn cảnh",
              "face",
              <div className="gcolor">
                <i style={{ background: colors[g.face] }} />
                <select
                  aria-label="Viễn cảnh"
                  value={g.face}
                  onChange={(e) => update({ face: +e.target.value })}
                >
                  {faces.map((x, i) => (
                    <option key={x} value={i} style={{ color: colors[i] }}>
                      ■ {x}
                    </option>
                  ))}
                </select>
              </div>,
            )}
            {field(
              "Chiến lược",
              "strategy",
              <select
                aria-label="Chiến lược"
                value={g.strategy}
                onChange={(e) => update({ strategy: e.target.value })}
              >
                <option value="">Khác</option>
                {strategies.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>,
            )}
          </>
        )}
        {field(
          "Tên " + label,
          "name",
          <input
            aria-label={"Tên " + label}
            placeholder={"Nhập tên " + label}
            value={g.name}
            maxLength={240}
            onChange={(e) => update({ name: e.target.value })}
          />,
          metric || bsc ? 3 : 2,
          true,
        )}
        {!okr && (
          <>
            {field(
              "Cách đo",
              "measure",
              <select
                aria-label="Cách đo"
                value={g.measure}
                onChange={(e) => {
                  const measure = e.target.value as Goal["measure"];
                  update({
                    measure,
                    min: null,
                    max: null,
                    ...(measure === "Không đo"
                      ? { unit: "", links: [], method: methods[0] }
                      : {}),
                  });
                }}
              >
                {measures.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>,
              1,
              false,
              [
                "Tổng hợp tiến độ từ mục tiêu con hoặc liên kết.",
                "Đạt từ mức tối thiểu trở lên.",
                "Đạt khi không vượt mức tối đa.",
                "Đạt khi kết quả nằm trong khoảng.",
              ][measures.indexOf(g.measure)],
            )}
            {measured ? (
              <>
                {field(
                  "Mục tiêu cần đạt",
                  "min",
                  <>
                    <div className="grow">
                      {g.measure !== "Tối đa" &&
                        number(
                          "min",
                          g.measure === "Trong khoảng" ? "Từ" : "Mức tối thiểu",
                        )}
                      {g.measure !== "Tối thiểu" &&
                        number(
                          "max",
                          g.measure === "Trong khoảng" ? "Đến" : "Mức tối đa",
                        )}
                    </div>
                    {errors.max && <small role="alert">{errors.max}</small>}
                  </>,
                  1,
                  true,
                )}
                {field(
                  "Đơn vị tính",
                  "unit",
                  <div className="grow">
                    <Pick
                      label="Đơn vị tính"
                      unit
                      items={s.units}
                      value={g.unit}
                      choose={(unit) => update({ unit })}
                    />
                    <Icon
                      label="Quản lý đơn vị tính"
                      onClick={() => open("units")}
                    >
                      <Ellipsis />
                    </Icon>
                  </div>,
                )}
              </>
            ) : (
              <small className="span2">
                Tiến độ tổng hợp từ các mục tiêu con và chỉ tiêu có kết quả.
              </small>
            )}
          </>
        )}
        {field(
          metric ? "Mã chỉ tiêu" : "Mã mục tiêu",
          "code",
          <input
            aria-label={metric ? "Mã chỉ tiêu" : "Mã mục tiêu"}
            value={g.code}
            maxLength={60}
            placeholder="Tự tạo nếu để trống"
            onChange={(e) => update({ code: e.target.value })}
          />,
        )}
        {field(
          "Kỳ thực hiện",
          "period",
          <button
            className="grow gwide"
            aria-label="Kỳ thực hiện"
            onClick={() => open("period")}
          >
            {periodName(g)}
            <CalendarDays />
          </button>,
          2,
          true,
        )}
        {field(
          "Đối tượng",
          "kind",
          <div className="gradio">
            {["Đơn vị", "Cá nhân"].map((x, i) => (
              <label key={x}>
                <input
                  type="radio"
                  checked={!!i === personal}
                  onChange={() => {
                    person(!!i);
                    update({ owner: "", rep: "" });
                  }}
                />
                {x}
              </label>
            ))}
          </div>,
          1,
          true,
        )}
        {field(
          personal ? "Người thực hiện" : "Đơn vị",
          "owner",
          <Pick
            label={personal ? "Người thực hiện" : "Đơn vị"}
            items={personal ? ids : orgIds}
            tree={!personal}
            value={g.owner}
            choose={(owner) => update({ owner, rep: "" })}
          />,
          personal ? 2 : 1,
          true,
        )}
        {!personal &&
          field(
            "Người đại diện",
            "rep",
            <Pick
              label="Người đại diện"
              items={ids}
              value={g.rep}
              choose={(rep) => update({ rep })}
            />,
          )}
        {!okr && (
          <>
            {field(
              "Trọng số (%)",
              "weight",
              <>
                {number("weight", "Trọng số")}
                <span title={g.owner ? "" : "Khai báo đối tượng trước"}>
                  <button
                    className="text"
                    disabled={!g.owner}
                    onClick={() => open("weight")}
                  >
                    Xem trọng số mục tiêu
                  </button>
                </span>
                {g.owner && g.start && total(same) !== 100 && (
                  <small className="gwarn">
                    Tổng cùng kỳ {nf(total(same))}% · Khác 100%
                  </small>
                )}
              </>,
            )}
            {(!bsc || measured) &&
              field(
                "Cách tính kết quả",
                "method",
                <>
                  <select
                    aria-label="Cách tính kết quả"
                    value={g.method}
                    onChange={(e) =>
                      update({
                        method: e.target.value as Goal["method"],
                        links: [],
                      })
                    }
                  >
                    {methods.map(
                      (x, i) =>
                        !(metric && (i === 1 || i === 2)) && (
                          <option key={x} value={x}>
                            {metric ? x.replace("mục tiêu", g.type + "s") : x}
                          </option>
                        ),
                    )}
                  </select>
                  {g.method === methods[5] && (
                    <a
                      className="text"
                      href={goalUrl("custom").href}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Cấu hình · Đang chờ đặc tả
                    </a>
                  )}
                  {[3, 4].includes(methods.indexOf(g.method)) &&
                    relation("links", "Chọn " + label + " liên kết")}
                  {errors.links && <small role="alert">{errors.links}</small>}
                </>,
                2,
              )}
          </>
        )}
        {!metric &&
          (g.type === "KPI" || okr || bsc || kids.some((x) => x.metric)) &&
          section(true)}
        {!nested && !metric && section(false)}
        {bsc &&
          field(
            "Mục tiêu bổ trợ",
            "supports",
            relation("supports", "Chọn mục tiêu bổ trợ"),
            3,
          )}
        {!metric &&
          field(
            "Mục tiêu cha",
            "parent",
            relation("parent", "Chọn mục tiêu cha", nested),
            3,
          )}
        {metric && errors.parent && (
          <small className="span3" role="alert">
            {errors.parent}
          </small>
        )}
        {field(
          "Tệp đính kèm",
          "files",
          <>
            <label className="gfile">
              <Paperclip /> Chọn tệp · Tối đa 25 MB mỗi tệp
              <input
                type="file"
                aria-label="Tệp đính kèm"
                multiple
                onChange={(e) => {
                  const added = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (
                    added.some(
                      (f) =>
                        !validFile(f.name) ||
                        !f.size ||
                        f.size > 25 * 1024 * 1024 ||
                        f.name.length > 220,
                    ) ||
                    added.length + g.files.length > 20
                  ) {
                    error({
                      files:
                        "Tối đa 20 tệp, mỗi tệp đến 25 MB. Chọn PDF, Office, ảnh, TXT hoặc CSV hợp lệ.",
                    });
                    return;
                  }
                  const map = new Map(files);
                  const info = added.map((f) => {
                    const id = uid();
                    map.set(id, f);
                    return { id, name: f.name, size: f.size };
                  });
                  attach(map);
                  update({ files: [...g.files, ...info] });
                }}
              />
            </label>
            {g.files.map((f) => (
              <div className="grow" key={f.id}>
                {files.has(f.id) ? (
                  f.name
                ) : portable ? (
                  <button
                    className="text"
                    onClick={() =>
                      downloadGoalFile(f.id).catch((e) =>
                        error({ files: e.message }),
                      )
                    }
                  >
                    {f.name}
                  </button>
                ) : (
                  <a
                    className="text"
                    href={"/goals/data?file=" + f.id}
                    download
                  >
                    {f.name}
                  </a>
                )}
                <Icon
                  label={"Bỏ " + f.name}
                  onClick={() =>
                    update({ files: g.files.filter((x) => x.id !== f.id) })
                  }
                >
                  <X />
                </Icon>
              </div>
            ))}
          </>,
          3,
        )}
        {field(
          "Mô tả",
          "description",
          <textarea
            rows={3}
            aria-label="Mô tả"
            maxLength={5000}
            value={g.description}
            onChange={(e) => update({ description: e.target.value })}
          />,
          3,
        )}
      </div>
      {active === "period" && (
        <PeriodPicker
          value={{ period: g.period, start: g.start, end: g.end }}
          choose={(v) => update(v)}
          close={hide}
        />
      )}
      {active === "units" && <Units items={s.units} save={save} close={hide} />}
      {active === "weight" && (
        <Weights
          all={all}
          g={g}
          close={hide}
          choose={(rows) => {
            const me = rows.find((x) => x.id === g.id);
            if (me) update({ weight: me.weight });
            change(
              mergeGoals(
                changes,
                rows.filter((x) => x.id !== g.id),
              ),
            );
          }}
        />
      )}
      {(active === "links" || active === "supports" || active === "parent") && (
        <Relations
          title={relLabel}
          close={hide}
          single={active === "parent"}
          list={all.filter(
            (x) =>
              x.id !== g.id &&
              (active === "links"
                ? x.metric === metric && (!metric || x.type === g.type)
                : !x.metric),
          )}
          value={active === "parent" ? (g.parent ? [g.parent] : []) : g[active]}
          choose={(v) =>
            update({ [active]: active === "parent" ? v[0] || "" : v })
          }
        />
      )}
      {child && (
        <Editor
          initial={child}
          nested
          s={s}
          goals={all}
          save={save}
          done={async (list, added) => {
            const parent = list.find((x) => x.id === g.id);
            if (parent) update({ weight: parent.weight });
            change(
              mergeGoals(
                changes,
                list.filter((x) => x.id !== g.id),
              ),
            );
            attach(new Map([...files, ...added]));
          }}
          close={() => add(undefined)}
        />
      )}
      {ask && (
        <Confirm
          text="Biểu mẫu có thay đổi chưa lưu. Bỏ những thay đổi này?"
          yes={close}
          no={() => confirm(false)}
        />
      )}
    </Modal>
  );
}
