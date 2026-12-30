import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  useState,
  type ReactNode,
  type ReactElement,
} from "react";
import { Columns3, GripVertical } from "lucide-react";
import { z } from "zod";
type Cell = ReactElement<{ children?: ReactNode; style?: React.CSSProperties }>;
function flatten(node: ReactNode): Cell[] {
  return Children.toArray(node).flatMap((child) =>
    !isValidElement<Cell["props"]>(child)
      ? []
      : child.type === Fragment
        ? flatten(child.props.children)
        : [child],
  );
}
const options = z.strictObject({
  order: z.array(z.number().int().nonnegative()),
  width: z.array(z.number().int().min(90).max(380)),
  hidden: z.array(z.number().int().nonnegative()),
});
type Layout = z.infer<typeof options>;
export function Columns({
  children,
  labels,
  account,
}: {
  children: ReactNode;
  labels: string[];
  account: string;
}) {
  const storage = "vk.columns.3012." + account;
  const basic: Layout = {
    order: labels.map((_, i) => i),
    width: labels.map((_, i) => (i === 0 ? 184 : 110)),
    hidden: [],
  };
  const [layout, set] = useState<Layout>(() => {
    try {
      const x = options.parse(JSON.parse(localStorage.getItem(storage) || ""));
      if (
        x.order.length === labels.length &&
        x.width.length === labels.length &&
        x.order[0] === 0 &&
        new Set(x.order).size === labels.length &&
        x.order.every((i) => i < labels.length) &&
        !x.hidden.includes(0)
      )
        return x;
    } catch {}
    return basic;
  });
  const [visible, customize] = useState(false);
  function change(v: Layout) {
    set(v);
    try {
      localStorage.setItem(storage, JSON.stringify(v));
    } catch {}
  }
  function move(i: number, j: number) {
    const order = [...layout.order];
    if (
      i <= 0 ||
      j <= 0 ||
      j >= order.length ||
      !Number.isInteger(i) ||
      i >= order.length
    )
      return;
    order.splice(j, 0, ...order.splice(i, 1));
    change({ ...layout, order });
  }
  function row(x: Cell) {
    const cells = flatten(x.props.children);
    return cloneElement(
      x,
      {},
      layout.order
        .filter((i) => !layout.hidden.includes(i) && cells[i])
        .map((i) =>
          cloneElement(cells[i], {
            key: i,
            style: {
              minWidth: i
                ? layout.width[i]
                : "min(" + layout.width[i] + "px, 42vw)",
            },
          }),
        ),
    );
  }
  return (
    <>
      <div className="kg-columns">
        <button
          className="kg-link"
          aria-expanded={visible}
          onClick={() => customize(!visible)}
        >
          <Columns3 /> Tùy chỉnh cột
        </button>
        {visible && (
          <div>
            {layout.order.map((k, i) => (
              <div
                key={k}
                draggable={i !== 0}
                className="kg-line"
                onDragStart={(e) =>
                  e.dataTransfer.setData("text/plain", String(i))
                }
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  move(Number(e.dataTransfer.getData("text/plain")), i);
                }}
              >
                <GripVertical />
                <label className="kg-check">
                  <input
                    type="checkbox"
                    checked={!layout.hidden.includes(k)}
                    disabled={!k}
                    onChange={(e) =>
                      change({
                        ...layout,
                        hidden: e.target.checked
                          ? layout.hidden.filter((j) => j !== k)
                          : [...layout.hidden, k],
                      })
                    }
                  />
                  {labels[k]}
                  {k === 0 ? " · Đã ghim" : ""}
                </label>
                <span className="kg-space" />
                <button
                  disabled={i < 2}
                  onClick={() => move(i, i - 1)}
                  aria-label={"Dịch trái " + labels[k]}
                >
                  ←
                </button>
                <button
                  disabled={!i || i === labels.length - 1}
                  onClick={() => move(i, i + 1)}
                  aria-label={"Dịch phải " + labels[k]}
                >
                  →
                </button>
                <input
                  type="range"
                  aria-label={"Độ rộng " + labels[k]}
                  value={layout.width[k]}
                  min={90}
                  max={380}
                  onChange={(e) =>
                    change({
                      ...layout,
                      width: layout.width.map((x, id) =>
                        id === k ? Number(e.target.value) : x,
                      ),
                    })
                  }
                />
              </div>
            ))}
            <button className="kg-btn" onClick={() => change(basic)}>
              Khôi phục mặc định
            </button>
          </div>
        )}
      </div>
      <div className="kg-scroll">
        <table>
          {flatten(children).map((part, i) =>
            cloneElement(
              part,
              { key: i },
              flatten(part.props.children).map(row),
            ),
          )}
        </table>
      </div>
    </>
  );
}
