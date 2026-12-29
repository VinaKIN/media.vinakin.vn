import { useRef, useState, type DragEvent, type PointerEvent } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Clock3,
  Columns2,
  Undo2,
  LockKeyhole,
  Ellipsis,
  CheckCircle2,
} from "lucide-react";
import { dateVN } from "../logic/model";
import {
  advances,
  roles,
  actors,
  pending,
  stages,
  type Order,
  type Stage,
} from "./logic/model";
import { money, useDesk } from "./shared";
import { reorder } from "./logic/plan";

export type Card = {
  id: string;
  title: string;
  due: string;
  lane: number;
  to?: number;
  sub: string;
  action: string;
  reason?: string;
  done?: boolean;
  blocked?: string;
  open: () => void;
  run?: () => void;
};
export const simple = ["Cần làm", "Đang làm", "Chờ duyệt", "Hoàn thành"];
const orderKeys = Object.keys(stages) as Stage[];
const laneMap = [0, 1, 1, 2, 1, 1, 2, 3, 3];
export function orderCard(
  o: Order,
  manager: boolean,
  open: (quick: boolean) => void,
  compact = false,
): Card {
  const i = orderKeys.indexOf(o.stage),
    left = o.steps.filter((x) => !x.done),
    done = !pending(o);
  const lane = compact ? laneMap[i] : i,
    next = compact ? laneMap[i + 1] : i + 1;
  const blocked = left.length
    ? "Còn " + left.length + " việc con · " + left[0].name
    : !manager
      ? "Chờ " + roles[actors[o.stage]]
      : undefined;
  return {
    id: o.id,
    title: o.name,
    due: o.due,
    lane,
    done,
    to: !done && !blocked && lane !== next ? next : undefined,
    action: done
      ? "Xem hồ sơ"
      : left.length
        ? "Xem việc con"
        : !manager
          ? "Xem tiến độ"
          : advances[o.stage],
    sub: roles[actors[o.stage]] + " · " + stages[o.stage],
    blocked: done ? undefined : blocked,
    reason: left.length
      ? ""
      : o.stage === "delivery"
        ? "Còn giao " + (o.qty - o.delivered) + "/" + o.qty
        : o.quote + " · " + money(o.total),
    open: () => open(false),
    run: !done && !blocked ? () => open(true) : undefined,
  };
}
export function OrderBoard({ orders }: { orders: Order[] }) {
  const { manager, nav, v } = useDesk();
  const cards = orders.map((o) =>
    orderCard(
      o,
      manager || (o.sale === v.role && actors[o.stage] === "sale"),
      (quick) => nav({ view: o.id, quick: quick ? "yes" : "" }),
    ),
  );
  return <Kanban labels={Object.values(stages)} cards={cards} board="orders" />;
}
function loadRanks(key: string): Record<number, string[]> {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "{}");
    if (
      list &&
      typeof list === "object" &&
      Object.values(list).every(
        (a) => Array.isArray(a) && a.every((x) => typeof x === "string"),
      )
    )
      return list;
  } catch {}
  return {};
}
export function Kanban({
  cards,
  labels,
  board,
}: {
  cards: Card[];
  labels: readonly string[];
  board: string;
}) {
  const { today, v } = useDesk();
  const key = "vk.wf.rank.3." + board + "." + v.role;
  const [ranks, rank] = useState(() => loadRanks(key));
  const [undo, backup] = useState<typeof ranks | null>(null),
    [notice, say] = useState("");
  const [drag, grab] = useState(""),
    [over, hover] = useState(-1),
    [target, aim] = useState("");
  const [hidden, fold] = useState<number[]>([]),
    [menu, setMenu] = useState("");
  const strip = useRef<HTMLDivElement>(null);
  const source = cards.find((c) => c.id === drag);
  const groups = labels.map((_, i) => {
    const sorted = ranks[i] || [],
      pos = (id: string) => {
        const k = sorted.indexOf(id);
        return k === -1 ? sorted.length : k;
      };
    return cards
      .filter((c) => c.lane === i)
      .sort(
        (a, b) =>
          pos(a.id) - pos(b.id) ||
          a.due.localeCompare(b.due) ||
          a.id.localeCompare(b.id),
      );
  });
  function persist(next: typeof ranks) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      rank(next);
      return true;
    } catch {
      say("Không lưu được thứ tự. Kiểm tra quyền lưu trên máy.");
      return false;
    }
  }
  function shift(c: Card, other?: string) {
    if (!other || other === c.id) return;
    // Giữ nguyên thứ tự các việc đang bị ẩn bởi bộ lọc.
    const ids = groups[c.lane].map((x) => x.id);
    const next = reorder(ids, c.id, other);
    const prior = ranks[c.lane] || [];
    let n = 0;
    const merged = prior
      .map((id) => (ids.includes(id) ? next[n++] : id))
      .concat(next.slice(n));
    if (persist({ ...ranks, [c.lane]: merged })) {
      backup(ranks);
      say("Đã đổi thứ tự ưu tiên của riêng bạn.");
      setMenu("");
    }
  }
  function reset() {
    grab("");
    hover(-1);
    aim("");
  }
  function drop(e: DragEvent, i: number, id = "") {
    e.preventDefault();
    e.stopPropagation();
    reset();
    if (!source || e.dataTransfer.getData("application/x-vk3") !== source.id)
      return;
    transfer(source, i, id);
  }
  function transfer(source: Card, i: number, id: string) {
    if (source.lane === i) {
      shift(source, id || groups[i].at(-1)?.id);
      return;
    }
    if (source.to !== i) {
      say(
        source.blocked ||
          (source.to !== undefined
            ? "Chỉ chuyển sang “" + labels[source.to] + "”."
            : "Dùng nút trên thẻ để tiếp tục."),
      );
      return;
    }
    source.run?.();
  }
  const pointer = useRef<{
    id: number;
    x: number;
    y: number;
    moving: boolean;
  } | null>(null);
  const touchTarget = (e: PointerEvent<HTMLSpanElement>) => {
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const lane = hit?.closest<HTMLElement>("[data-lane]");
    if (!lane || !strip.current?.contains(lane)) return null;
    return {
      lane: Number(lane.dataset.lane),
      id: hit?.closest<HTMLElement>(".w3-card")?.dataset.id || "",
    };
  };
  function moveTouch(e: PointerEvent<HTMLSpanElement>, card: Card) {
    const start = pointer.current;
    const el = strip.current;
    if (!start || start.id !== e.pointerId || !el) return;
    if (!start.moving) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return;
      start.moving = true;
      grab(card.id);
      say("");
      setMenu("");
    }
    const box = el.getBoundingClientRect();
    if (e.clientX < box.left + 32) el.scrollLeft -= 18;
    if (e.clientX > box.right - 32) el.scrollLeft += 18;
    const dest = touchTarget(e);
    hover(dest?.lane ?? -1);
    aim(dest?.id || "");
  }
  function finishTouch(e: PointerEvent<HTMLSpanElement>, card: Card) {
    const start = pointer.current;
    if (!start || start.id !== e.pointerId) return;
    pointer.current = null;
    reset();
    if (!start.moving) return;
    const dest = touchTarget(e);
    if (dest) transfer(card, dest.lane, dest.id);
  }
  function point(e: DragEvent, i: number) {
    if (!source) return;
    e.preventDefault();
    hover(i);
    const el = strip.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (e.clientX > r.right - 54) el.scrollLeft += 22;
    else if (e.clientX < r.left + 54) el.scrollLeft -= 22;
  }
  const visible = groups.map(
    (g, i) =>
      g.length ||
      source?.to === i ||
      board !== "orders" ||
      i !== labels.length - 1,
  );
  return (
    <div className="w3-kanban" data-board={board}>
      <div className="w3-instruct">
        <GripVertical size={16} />
        <span>
          {source
            ? source.to !== undefined
              ? "Thả vào " + labels[source.to] + " để tiếp tục."
              : source.blocked || "Kéo trong cột để xếp ưu tiên."
            : "Kéo thẻ hoặc bấm nút bên dưới tên việc. Kéo trong cột để đổi ưu tiên."}
        </span>
        <span className="w3-touch">
          {source ? (
            source.to !== undefined ? (
              "Thả vào " + labels[source.to] + " để tiếp tục."
            ) : (
              source.blocked || "Đổi vị trí trong cột."
            )
          ) : (
            <>
              <span className="w3-swipe">Vuốt để xem cột. </span>
              <span className="w3-tablet">Kéo thẻ bằng tay nắm. </span>Chạm nút
              trên thẻ để tiếp tục.
            </>
          )}
        </span>
        {
          <select
            className={board === "orders" ? "" : "w3-jump"}
            aria-label="Đến cột"
            value=""
            onChange={(e) => {
              const i = Number(e.target.value);
              fold(hidden.filter((k) => k !== i));
              strip.current
                ?.querySelector('[data-lane="' + i + '"]')
                ?.scrollIntoView({ block: "nearest", inline: "start" });
            }}
          >
            <option value="" disabled>
              Đến cột…
            </option>
            {labels.map(
              (t, i) =>
                visible[i] && (
                  <option key={t} value={i}>
                    {t} ({groups[i].length})
                  </option>
                ),
            )}
          </select>
        }
      </div>
      {notice && (
        <div role="status" className="w3-msg">
          {notice}
          {undo && (
            <button
              onClick={() => {
                if (persist(undo)) {
                  backup(null);
                  say("Đã khôi phục thứ tự.");
                }
              }}
            >
              <Undo2 size={16} />
              Hoàn tác
            </button>
          )}
          <button
            onClick={() => {
              say("");
              backup(null);
            }}
          >
            Đóng
          </button>
        </div>
      )}
      <div
        className="w3-lanes"
        ref={strip}
        data-dragging={!!drag}
        data-wide={board === "orders"}
      >
        {groups.map((group, i) => {
          const closed = hidden.includes(i) && !drag,
            valid = source && source.to === i;
          if (!visible[i]) return null;
          return (
            <section
              key={labels[i]}
              data-lane={i}
              className="w3-lane"
              data-fold={closed}
              data-valid={!!valid}
              data-over={over === i && valid}
              data-muted={!!source && !valid && i !== source.lane}
              onDragOver={(e) => point(e, i)}
              onDrop={(e) => drop(e, i)}
            >
              <button
                className="w3-lanehead"
                aria-expanded={!closed}
                onClick={() =>
                  fold(closed ? hidden.filter((k) => k !== i) : [...hidden, i])
                }
              >
                <i />
                <strong>{labels[i]}</strong>
                <span>{group.length}</span>
                {closed ? <Columns2 size={15} /> : <ChevronDown size={16} />}
              </button>
              {valid && (
                <div className="w3-drop">Thả tại đây · {source.action}</div>
              )}
              {!closed && (
                <>
                  {!group.length && !valid && (
                    <small className="w3-none">Chưa có việc</small>
                  )}
                  {group.map((c, j) => {
                    const late = !c.done && !!c.due && c.due < today;
                    return (
                      <article
                        key={c.id}
                        data-id={c.id}
                        className="w3-card"
                        draggable
                        data-here={
                          target === c.id && source?.lane === i && drag !== c.id
                        }
                        data-drag={drag === c.id}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("application/x-vk3", c.id);
                          e.dataTransfer.effectAllowed = "move";
                          grab(c.id);
                          say("");
                          backup(null);
                          setMenu("");
                        }}
                        onDragEnd={reset}
                        onDragOver={() => aim(c.id)}
                        onDragLeave={() => aim("")}
                        onDrop={(e) => drop(e, i, c.id)}
                      >
                        <div className="w3-cap">
                          <span
                            className="w3-grip"
                            aria-hidden="true"
                            onPointerDown={(e) => {
                              if (
                                e.pointerType === "mouse" ||
                                !e.isPrimary ||
                                window.matchMedia(
                                  "(max-width: 767px), (max-height: 500px) and (pointer: coarse)",
                                ).matches
                              )
                                return;
                              e.preventDefault();
                              e.currentTarget.setPointerCapture(e.pointerId);
                              pointer.current = {
                                id: e.pointerId,
                                x: e.clientX,
                                y: e.clientY,
                                moving: false,
                              };
                            }}
                            onPointerMove={(e) => moveTouch(e, c)}
                            onPointerUp={(e) => finishTouch(e, c)}
                            onLostPointerCapture={(e) => {
                              if (pointer.current?.id === e.pointerId) {
                                pointer.current = null;
                                reset();
                              }
                            }}
                          >
                            <GripVertical size={16} />
                          </span>
                          <span>{c.id}</span>
                          <small data-late={late}>
                            {c.done ? (
                              <CheckCircle2 size={13} />
                            ) : (
                              <Clock3 size={13} />
                            )}
                            {c.done
                              ? "Đã xử lý"
                              : !c.due
                                ? "Đề xuất"
                                : (late
                                    ? "Trễ · "
                                    : c.due === today
                                      ? "Hôm nay · "
                                      : "") + dateVN(c.due).slice(0, 5)}
                          </small>
                          {group.length > 1 && (
                            <button
                              aria-label={"Ưu tiên " + c.id}
                              aria-expanded={menu === c.id}
                              onClick={() => setMenu(menu === c.id ? "" : c.id)}
                            >
                              <Ellipsis size={18} />
                            </button>
                          )}
                        </div>
                        {menu === c.id && (
                          <div className="w3-sort">
                            <button
                              disabled={!j}
                              onClick={() => shift(c, group[j - 1].id)}
                            >
                              <ChevronUp size={16} />
                              Lên
                            </button>
                            <button
                              disabled={j === group.length - 1}
                              onClick={() => shift(c, group[j + 1].id)}
                            >
                              <ChevronDown size={16} />
                              Xuống
                            </button>
                          </div>
                        )}
                        <button className="w3-name" onClick={c.open}>
                          <strong>{c.title}</strong>
                          <span>{c.sub}</span>
                          {c.reason && <small>{c.reason}</small>}
                        </button>
                        {c.blocked && (
                          <small className="w3-block">
                            <LockKeyhole size={13} />
                            {c.blocked}
                          </small>
                        )}
                        <button
                          className="w3-next"
                          data-open={!c.run}
                          onClick={c.run || c.open}
                        >
                          {c.action}
                          <ArrowRight size={15} />
                        </button>
                      </article>
                    );
                  })}
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
