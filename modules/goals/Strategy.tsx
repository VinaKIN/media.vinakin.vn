import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  BookOpen,
  Cog,
  Ellipsis,
  GitFork,
  Plus,
  TrendingUp,
  Users,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { Actions, type ViewData } from "./Display";
import {
  colors,
  faces,
  strategies,
  target,
  nf,
  type Snapshot,
  type Goal,
} from "./logic/model";
import { Gauge, Icon, Owner, Pop } from "./ui";
function CollapseMenu({
  column = false,
  onChange,
}: {
  column?: boolean;
  onChange: () => void;
}) {
  const [open, set] = useState(false);
  const name = column ? "cột" : "hàng";
  return (
    <div className="ganchor">
      <Icon label={"Tùy chọn " + name} onClick={() => set(!open)}>
        <Ellipsis />
      </Icon>
      {open && (
        <Pop close={() => set(false)}>
          <button
            onClick={() => {
              onChange();
              set(false);
            }}
          >
            Thu gọn {name}
          </button>
        </Pop>
      )}
    </div>
  );
}
export function Strategy({
  s,
  view,
  relations,
  create,
}: {
  s: Snapshot;
  view: ViewData;
  relations: boolean;
  create: (face: number) => void;
}) {
  const [cols, shut] = useState<string[]>([]),
    [rows, hide] = useState<number[]>([]),
    [paths, draw] = useState<string[]>([]);
  const grid = useRef<HTMLDivElement>(null);
  const data = view.rows;
  const headers = [...strategies, ""].filter(
    (t) => data.some((x) => x.strategy === t) || (!data.length && !t),
  );
  const template =
    "clamp(125px,12vw,187px) " +
    headers
      .map((x) => (cols.includes(x) ? "45px" : "minmax(212px,1fr)"))
      .join(" ");
  const style = {
    gridTemplateColumns: template,
    gridTemplateRows:
      "36px " +
      faces
        .map((_, i) => (rows.includes(i) ? "46px" : "minmax(min-content,1fr)"))
        .join(" "),
  };
  useLayoutEffect(() => {
    const el = grid.current!;
    function render() {
      const origin = el.getBoundingClientRect(),
        lines: string[] = [];
      function rect(id: string) {
        return el
          .querySelector('[data-goal="' + id + '"]')
          ?.getBoundingClientRect();
      }
      if (relations)
        for (const g of data) {
          const a = rect(g.id);
          if (!a) continue;
          for (const k of g.supports) {
            const b = rect(k);
            if (!b) continue;
            const vertical = Math.abs(a.y - b.y) > a.height * 0.7;
            const x = vertical
                ? a.left + a.width / 2
                : a.x < b.x
                  ? a.right
                  : a.left,
              y = vertical
                ? a.y < b.y
                  ? a.bottom
                  : a.top
                : a.top + a.height / 2;
            const endX = vertical
                ? b.left + b.width / 2
                : a.x < b.x
                  ? b.left
                  : b.right,
              endY = vertical
                ? a.y < b.y
                  ? b.top
                  : b.bottom
                : b.top + b.height / 2;
            const mid = (y + endY) / 2 - origin.top;
            lines.push(
              "M" +
                (x - origin.left) +
                " " +
                (y - origin.top) +
                (vertical
                  ? " V" +
                    mid +
                    " H" +
                    (endX - origin.left) +
                    " V" +
                    (endY - origin.top)
                  : " H" + (endX - origin.left)),
            );
          }
        }
      draw(lines);
    }
    const observer = new ResizeObserver(render);
    observer.observe(el);
    el.querySelectorAll("[data-goal],.gcell").forEach((x) =>
      observer.observe(x),
    );
    return () => observer.disconnect();
  }, [data, relations, cols, rows, s.locked, s.pref.card]);
  function card(g: Goal) {
    const result = view.results.get(g.id)!,
      count = s.goals.filter((h) => h.parent === g.id).length;
    const values = [
      <small key="id">{g.code}</small>,
      <button
        className="gcardname"
        key="name"
        title={g.name}
        onClick={() => view.go("detail")}
      >
        {g.name}
      </button>,
      <div key="measure" className="gvalue">
        {g.measure !== "Không đo" && (
          <span title={g.measure}>
            {nf(result.value)} /{" "}
            {g.measure === "Tối đa"
              ? "≤ "
              : g.measure === "Tối thiểu"
                ? ""
                : " "}
            {target(g)} {g.unit === "Phần trăm" ? "%" : g.unit}
          </span>
        )}
        <Gauge value={result.progress} color={colors[g.face]} />
      </div>,
      <small key="children">
        <GitFork /> {count} mục tiêu con
      </small>,
      <Owner key="who" id={g.owner} />,
    ];
    return (
      <article className="gcard" key={g.id} data-goal={g.id}>
        {(s.locked ?? s.pref.card).map((x) => x.on && values[x.i])}
        <Actions g={g} view={view} />
      </article>
    );
  }
  return (
    <div className="gmapscroll">
      <div ref={grid} className="gmatrix" style={style}>
        <div className="gaxis">Viễn cảnh</div>
        {headers.map((t) => (
          <div className="gcolumn" key={t}>
            {cols.includes(t) ? (
              <Icon
                label={"Mở cột " + (t || "Khác")}
                onClick={() => shut(cols.filter((x) => x !== t))}
              >
                <ChevronRight />
              </Icon>
            ) : (
              <>
                <span>{t || "Khác"}</span>
                <CollapseMenu column onChange={() => shut([...cols, t])} />
              </>
            )}
          </div>
        ))}
        {faces.map((face, i) => {
          const I = [TrendingUp, Users, Cog, BookOpen][i],
            list = data.filter((g) => g.face === i),
            closed = rows.includes(i);
          return (
            <div
              key={face}
              className={"gstripe" + (closed ? " closed" : "")}
              style={{ "--accent": colors[i] } as CSSProperties}
            >
              <div className="gface">
                {closed ? (
                  <button onClick={() => hide(rows.filter((x) => x !== i))}>
                    <ChevronDown />
                    {face}
                  </button>
                ) : (
                  <>
                    <div className="grow">
                      <span>
                        <I />
                      </span>
                      <CollapseMenu onChange={() => hide([...rows, i])} />
                    </div>
                    <b>{face}</b>
                    <div className="grow">
                      <small>{list.length} mục tiêu</small>
                      <Icon
                        label={"Thêm mục tiêu " + face}
                        onClick={() => create(i)}
                      >
                        <Plus />
                      </Icon>
                    </div>
                  </>
                )}
              </div>
              {headers.map((t) => (
                <div key={t} className="gcell">
                  {!closed &&
                    !cols.includes(t) &&
                    list.filter((g) => g.strategy === t).map(card)}
                </div>
              ))}
            </div>
          );
        })}
        <svg className="garrows" aria-hidden>
          <defs>
            <marker
              id="gsupport"
              markerWidth="6"
              markerHeight="7"
              refX="5"
              refY="3.5"
              orient="auto"
            >
              <path d="M0 0L6 3.5L0 7Z" fill="#50688c" />
            </marker>
          </defs>
          {relations &&
            paths.map((d, i) => (
              <path
                d={d}
                key={i}
                fill="none"
                stroke="#50688c"
                strokeWidth="1.55"
                strokeLinejoin="round"
                markerEnd="url(#gsupport)"
              />
            ))}
        </svg>
      </div>
    </div>
  );
}
