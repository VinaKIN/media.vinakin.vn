import { useState } from "react";
import {
  checkGraph,
  simulate,
  removeNode,
  kinds,
  branch,
  defaults,
  type FlowNode,
} from "./flow";
import { Drop, Grip, Heading, Select, useStudio } from "./kit";
export function Designer() {
  const { s, save, notify } = useStudio(),
    g = s.graph,
    [id, pick] = useState(g[0].id),
    [zoom, scale] = useState(100),
    [event, signal] = useState(0),
    [arm, ab] = useState(0),
    [step, advance] = useState(-1);
  const node = g.find((x) => x.id === id) ?? g[0],
    errors = checkGraph(g);
  const trail = errors.length
    ? []
    : simulate(g, event === 0 ? "click" : event === 1 ? "open" : "none", arm);
  const current = trail[step];
  const write = (next: FlowNode[]) => {
    advance(-1);
    void save("flow", "Sửa quy trình", (x) => {
      x.graph = next;
    });
  };
  function insert(raw: string, at: string) {
    const [type, key] = raw.split(":");
    if (type === "move" && at === key) return;
    const target = g.find((x) => x.id === at);
    if (!target || target.kind === "Bắt đầu")
      return notify("Chọn vị trí sau điểm bắt đầu.");
    try {
      const moved = g.find((x) => x.id === key),
        kind = kinds[+key];
      const data = type === "move" ? removeNode(g, key) : g;
      const item: FlowNode =
        type === "move" && moved
          ? { ...moved, next: [at] }
          : {
              id: crypto.randomUUID(),
              kind,
              value: defaults[+key],
              next: [at],
            };
      const next = data.map((n) => ({
        ...n,
        next: n.next.map((x) => (x === at ? item.id : x)),
      }));
      next.splice(
        next.findIndex((x) => x.id === at),
        0,
        item,
      );
      write(next);
      pick(item.id);
    } catch {
      notify("Chuyển từng khối đơn, giữ nguyên điểm bắt đầu và các nhánh.");
    }
  }
  function append(k: number, copy = false) {
    if (node.next.length > 1)
      return notify("Chọn một nhánh đích trước khi thêm.");
    const item: FlowNode = {
      id: crypto.randomUUID(),
      kind: kinds[k],
      value: copy ? node.value : defaults[k],
      next: node.next,
    };
    const next = g.flatMap((n) =>
      n.id === node.id ? [{ ...n, next: [item.id] }, item] : [n],
    );
    write(next);
    pick(item.id);
  }
  function configure(change: Partial<FlowNode>) {
    write(g.map((n) => (n.id === node.id ? { ...n, ...change } : n)));
  }
  return (
    <>
      <Heading
        title="Trình dựng quy trình"
        sub={
          "Bản nháp " +
          (s.versions.length + 1) +
          " · " +
          s.versions.length +
          " phiên bản thử đã khóa"
        }
      >
        <div className="vrow">
          <button
            onClick={() =>
              notify(
                errors.join(" ") || "Đã kiểm tra các đường nối và khung giờ.",
              )
            }
          >
            Kiểm tra
          </button>
          <button
            className="vprimary"
            disabled={
              !!errors.length ||
              JSON.stringify(g) === JSON.stringify(s.versions.at(-1))
            }
            onClick={() =>
              save(
                "flow",
                "Khóa phiên bản thử",
                (x) => x.versions.push(g),
                false,
              )
            }
          >
            Khóa phiên bản thử
          </button>
        </div>
      </Heading>
      <div className="vrow">
        <button disabled={zoom <= 60} onClick={() => scale(zoom - 10)}>
          −
        </button>
        <button onClick={() => scale(100)}>Căn hàng · {zoom}%</button>
        <button disabled={zoom >= 150} onClick={() => scale(zoom + 10)}>
          +
        </button>
        <Select
          label="Tương tác khách"
          value={["Đã nhấp", "Chỉ mở", "Chưa mở"][event]}
          items={["Đã nhấp", "Chỉ mở", "Chưa mở"]}
          on={(v) => {
            signal(["Đã nhấp", "Chỉ mở", "Chưa mở"].indexOf(v));
            advance(-1);
          }}
        />
        <Select
          label="Nhánh thử"
          value={arm ? "B" : "A"}
          items={["A", "B"]}
          on={(v) => {
            ab(Number(v === "B"));
            advance(-1);
          }}
        />
        <button
          className="vprimary"
          disabled={!!errors.length}
          onClick={() => {
            const i = (step + 1) % trail.length;
            advance(i);
            pick(trail[i].id);
            document
              .getElementById("flow-" + trail[i].id)
              ?.scrollIntoView({ block: "nearest" });
          }}
        >
          {!current
            ? "Chạy thử"
            : step === trail.length - 1
              ? "Chạy lại"
              : "Bước tiếp"}
        </button>
        {current && (
          <b>
            {step + 1}/{trail.length} · {current.kind} · {current.value}
          </b>
        )}
      </div>
      {errors.length > 0 && <mark>{errors.join(" ")}</mark>}
      <div className="vthree">
        <div className="vpanel vstack">
          <h3>Thêm sau khối chọn</h3>
          {kinds.map(
            (k, i) =>
              i > 0 && (
                <div className="vrow" key={k}>
                  <Grip id={"flow:add:" + i} label={k} />
                  <button onClick={() => append(i)}>+ {k}</button>
                </div>
              ),
          )}
        </div>
        <div className="vcanvas vscroll">
          <div className="vstack" style={{ zoom: zoom / 100 }}>
            {g.map((n, j) => (
              <Drop
                kind="flow"
                label={"Trước " + n.kind + " " + (j + 1)}
                key={n.id}
                onDrop={(raw) => insert(raw, n.id)}
                invalid={j === 0}
              >
                <article
                  id={"flow-" + n.id}
                  className={
                    "vpanel vstack vnode " +
                    (current === n ? "von" : node === n ? "vselected" : "")
                  }
                >
                  <div className="vrow">
                    {j > 0 && <Grip id={"flow:move:" + n.id} label={n.kind} />}
                    <button onClick={() => pick(n.id)}>
                      {j + 1}. {n.kind}
                    </button>
                  </div>
                  <strong>{n.value}</strong>
                  <div className="vrow">
                    {n.next.map((to, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          pick(to);
                          document
                            .getElementById("flow-" + to)
                            ?.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        {branch(n.kind)
                          ? n.kind === "Chia A/B"
                            ? i
                              ? "B"
                              : "A"
                            : i
                              ? "Không"
                              : "Có"
                          : ""}{" "}
                        ↳ {g.findIndex((x) => x.id === to) + 1}
                      </button>
                    ))}
                    {!n.next.length && <small>Kết thúc</small>}
                  </div>
                </article>
              </Drop>
            ))}
          </div>
        </div>
        <div className="vpanel vstack" key={node.id + node.value}>
          <h3>{node.kind}</h3>
          {node.kind === "Bắt đầu" || node.kind === "Nếu / thì" ? (
            <Select
              label="Điều kiện"
              value={node.value}
              items={
                node.kind === "Bắt đầu"
                  ? [
                      "Vào nhóm",
                      "Gửi form",
                      "Nhấp liên kết",
                      "Đổi điểm",
                      "Theo lịch",
                    ]
                  : ["Đã mở", "Đã nhấp"]
              }
              on={(value) => configure({ value })}
            />
          ) : (
            <form
              className="vstack"
              onSubmit={(e) => {
                e.preventDefault();
                configure({
                  value: String(
                    new FormData(e.currentTarget).get("value") ?? "",
                  ),
                });
              }}
            >
              <label>
                Cấu hình
                <textarea name="value" defaultValue={node.value} />
              </label>
              <button>Áp dụng</button>
            </form>
          )}
          {Array.from({ length: branch(node.kind) ? 2 : 1 }, (_, i) => (
            <label key={i}>
              Nối đến {i + 1}
              <select
                value={node.next[i] ?? ""}
                onChange={(e) => {
                  const next = [...node.next];
                  next[i] = e.target.value;
                  configure({ next: next.filter(Boolean) });
                }}
              >
                <option value="">Kết thúc</option>
                {g.map(
                  (x, index) =>
                    index > 0 &&
                    x !== node && (
                      <option key={x.id} value={x.id}>
                        {index + 1} · {x.kind}
                      </option>
                    ),
                )}
              </select>
            </label>
          ))}
          {node !== g[0] && (
            <>
              <button onClick={() => append(kinds.indexOf(node.kind), true)}>
                Sao chép
              </button>
              <button
                disabled={node.next.length > 1}
                onClick={() => {
                  write(removeNode(g, node.id));
                  pick(g[0].id);
                }}
              >
                Gỡ và nối lại
              </button>
            </>
          )}
          <small>Đồng hồ mô phỏng theo bước. Không gửi tin.</small>
          {s.versions.map((v, i) => (
            <button key={i} onClick={() => write(v)}>
              Nạp bản {i + 1} vào nháp
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
