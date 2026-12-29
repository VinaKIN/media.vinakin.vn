import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  GitFork,
  Minus,
  Plus,
  Waypoints,
  Network,
  SquareStack,
} from "lucide-react";
import { Actions, branches, Empty, type ViewData } from "./Display";
import { Gauge, Icon, Owner } from "./ui";
import { colors, who, periodName, type Goal } from "./logic/model";
export function Diagram({
  owner,
  view,
  reveal,
}: {
  owner: string;
  view: ViewData;
  reveal: () => void;
}) {
  const [down, layout] = useState(false),
    [zoom, scale] = useState(100);
  const scroller = useRef<HTMLDivElement>(null),
    drag = useRef<number[]>([]);
  const { rows, results, toggle, collapsed } = view,
    kids = branches(rows);
  const center = () => {
    const el = scroller.current;
    if (el) {
      el.scrollLeft = down ? (el.scrollWidth - el.clientWidth) / 2 : 0;
      el.scrollTop = down ? 0 : (el.scrollHeight - el.clientHeight) / 2;
    }
  };
  useLayoutEffect(center, [owner, down, rows.length]);
  const control = (id: string, n: number) => (
    <Icon
      label={collapsed.includes(id) ? "Mở nhánh" : "Thu nhánh"}
      onClick={() => toggle(id)}
    >
      {collapsed.includes(id) ? <Plus /> : <Minus />}
      <small>{n}</small>
    </Icon>
  );
  function branch(g: Goal): ReactNode {
    const r = results.get(g.id)!,
      children = kids(g.id);
    return (
      <li key={g.id}>
        <div className="gnode">
          <div className="grow">
            <small>
              {g.type} · {periodName(g)}
            </small>
            <Actions g={g} view={view} />
          </div>
          <button className="text" onClick={() => view.go("detail")}>
            {g.name}
          </button>
          <Gauge
            value={r.progress}
            color={g.type === "BSC" ? colors[g.face] : undefined}
          />
          <div className="grow">
            <Owner id={g.owner} />
            {!!children.length && control(g.id, children.length)}
          </div>
        </div>
        {!!children.length && !collapsed.includes(g.id) && (
          <ul>{children.map(branch)}</ul>
        )}
      </li>
    );
  }
  return (
    <div className="gdiagram">
      <div className="grow">
        <button className="text" onClick={reveal}>
          {who(owner)}
        </button>
        <Icon
          label={down ? "Sơ đồ ngang" : "Sơ đồ dọc"}
          onClick={() => layout(!down)}
        >
          {down ? <Waypoints /> : <Network />}
        </Icon>
      </div>
      {!rows.length ? (
        <Empty />
      ) : (
        <div
          ref={scroller}
          className="gpan"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button,a") || e.button !== 0)
              return;
            const el = e.currentTarget;
            drag.current = [e.clientX, e.clientY, el.scrollLeft, el.scrollTop];
            el.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const el = e.currentTarget;
            if (!el.hasPointerCapture(e.pointerId) || !drag.current.length)
              return;
            const [x, y, l, t] = drag.current;
            el.scrollLeft = l + x - e.clientX;
            el.scrollTop = t + y - e.clientY;
          }}
          onLostPointerCapture={() => (drag.current = [])}
        >
          <div
            style={{ zoom: zoom / 100 }}
            className={"gtree " + (down ? "down" : "across")}
          >
            <div className="groot">
              <Owner id={owner} />
              <div className="grow">
                <span>
                  <GitFork /> {rows.filter((x) => !x.metric).length} mục tiêu
                </span>
                {control("root", kids("").length)}
              </div>
            </div>
            {!collapsed.includes("root") && <ul>{kids("").map(branch)}</ul>}
          </div>
        </div>
      )}
      <div className="gzoom">
        <Icon
          label="Thu nhỏ"
          disabled={zoom <= 40}
          onClick={() => scale(zoom - 10)}
        >
          <Minus />
        </Icon>
        <button onClick={() => scale(100)}>{zoom}%</button>
        <Icon
          label="Phóng to"
          disabled={zoom >= 180}
          onClick={() => scale(zoom + 10)}
        >
          <Plus />
        </Icon>
        <Icon label="Về vị trí gốc" onClick={center}>
          <SquareStack />
        </Icon>
      </div>
    </div>
  );
}
