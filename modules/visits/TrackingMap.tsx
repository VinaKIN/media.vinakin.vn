import { useEffect, useRef, useState } from "react";
import { Crosshair, Maximize2, Minimize2, Minus, Plus, LocateFixed } from "lucide-react";
import { markerState, project, stopKey, type Member, type Point } from "./logic/tracking";
import { timeText, type Row } from "./logic/summary";
import { state, type Fix, type Visit } from "./logic/routes";
import type { BoardProps } from "./types";

type Pin = { row: Row; name: string; label: string; event?: Visit };
type Props = {
  p: BoardProps;
  people: Member[];
  person?: Member;
  select: (id: string) => void;
  details: (row: Row) => void;
};
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((x) => x[0])
    .slice(-2)
    .join("")
    .toUpperCase();
// The public illustration represents no addresses. It never takes a geographic coordinate.
function Illustration() {
  const streets = [
    "M-30 125Q120 127 195 91T437 122L539 180L702 138L940 45",
    "M-90 394L116 352L307 318Q368 288 418 297L711 350L955 316",
    "M68 560L130 396Q226 227 170 90L143 -50",
    "M283 -15L306 150L339 315L417 547",
    "M464 -15Q362 99 434 238T487 434L542 544",
    "M739 -40L683 172L695 368Q684 463 578 555",
    "M-35 258L190 252Q348 219 490 224T916 206",
    "M-10 452L202 408L398 404Q531 369 645 440L930 428",
    "M887 550Q735 331 743 261L774 81L858 -32",
    "M100 12L308 46Q382 84 439 41L567 -28",
    "M-42 103L122 165L357 182L542 71L968 98",
    "M138 -20L254 141Q290 177 277 245L210 547",
    "M29 -10L47 144L24 289L94 504",
    "M580 -26L518 144L574 291Q627 366 610 560",
  ];
  const labels = [
    ["TÂY BẮC", 146, 62],
    ["KHU ĐÔ THỊ", 338, 147],
    ["CÔNG VIÊN", 223, 297],
    ["TRUNG TÂM", 389, 360],
    ["BỜ ĐÔNG", 756, 157],
    ["KHU NAM", 528, 454],
    ["KHU DÂN CƯ", 107, 421],
    ["KHU THƯƠNG MẠI", 753, 416],
  ];
  return (
    <>
      <defs>
        <pattern
          id="vt-blocks"
          width="66"
          height="46"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-14)"
        >
          <rect width="66" height="46" fill="#edf1f4" />
          <path fill="#dfe7ea" d="M3 3h11v14H3zM17 3h10v6H17zM35 3h24v11H35zM3 29h24v9H3zM39 28h12v13H39z" />
          <path d="M0 0H66V46H0ZM31 0V46M0 22H66M52 22V46" stroke="#fff" strokeWidth="3" fill="none" />
        </pattern>
        <pattern id="vt-grid" href="#vt-blocks" patternTransform="rotate(24)" />
      </defs>
      <rect width="900" height="510" fill="url(#vt-blocks)" />
      <path d="M214 0H900V510H582L476 400 323 267Z" fill="url(#vt-grid)" />
      <g fill="#c8ecd4">
        <path d="M0 0H196L175 81 68 108 0 74ZM0 260L112 266 82 345 0 383ZM505 0L573 114 702 66 850 0Z" />
        <path d="M174 259L262 244 248 320 163 334ZM304 429L393 415 428 510H289ZM765 256L900 242V304L801 322ZM365 60L423 12 475 53 407 136Z" />
        <path d="M88 424l102-23 12 34-100 25zM63 185l63-15 12 34-69 18zM512 303l44-12 17 45-44 17zM717 443l65-21 23 66-72 19z" />
      </g>
      <path
        d="M315 44Q364 4 388 57L379 115Q362 118 352 94Q297 117 315 44ZM202 275q14-20 23 0l-5 32-34 7z"
        fill="#a8dcef"
      />
      <path
        d="M426 -25C460 90 598 83 590 175S537 269 615 330S814 392 820 565"
        fill="none"
        stroke="#b2e4d6"
        strokeWidth="61"
      />
      <path
        d="M426 -25C460 90 598 83 590 175S537 269 615 330S814 392 820 565"
        fill="none"
        stroke="#8ccfee"
        strokeWidth="41"
      />
      {streets.map((d, i) => (
        <g key={d} fill="none">
          <path d={d} stroke="#c1cdda" strokeWidth={i < 8 ? 8 : 4} />
          <path d={d} stroke={i === 1 || i === 4 ? "#fff4ce" : "white"} strokeWidth={i < 8 ? 5 : 2.5} />
        </g>
      ))}
      {labels.map(([name, x, y]) => (
        <text
          key={name}
          x={x}
          y={y}
          fill="#536c75"
          fontSize="11"
          fontWeight="600"
          letterSpacing="1.6"
          textAnchor="middle"
          stroke="#fff"
          strokeWidth="3"
          paintOrder="stroke"
        >
          {name}
        </text>
      ))}
    </>
  );
}
const layout = [
  [345, 235],
  [156, 157],
  [680, 128],
  [702, 317],
  [258, 369],
  [518, 395],
];
function locations(count: number): Point[] {
  if (count <= 6) return layout.slice(0, count).map(([x, y]) => ({ x, y }));
  const cols = Math.ceil(Math.sqrt(1.7 * count));
  return Array.from({ length: count }, (_, i) => ({
    x: 100 + ((i % cols) * 700) / (cols - 1),
    y: 90 + (320 * Math.floor(i / cols)) / Math.max(1, Math.ceil(count / cols) - 1),
  }));
}
function Diagram({
  pins,
  coords,
  select,
  demo,
  overview,
}: {
  pins: Pin[];
  coords: Point[];
  select: (pin: Pin) => void;
  demo: boolean;
  overview: boolean;
}) {
  const [zoom, scale] = useState(1),
    [offset, pan] = useState({ x: 0, y: 0 }),
    [wide, expand] = useState(false);
  const drag = useRef<Point | undefined>(undefined);
  const fit = () => {
    scale(1);
    pan({ x: 0, y: 0 });
  };
  const adjust = (delta: number) => {
    const z = Math.max(1, Math.min(4, zoom + delta));
    scale(z);
    if (z === 1) fit();
  };
  useEffect(() => {
    if (!wide) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [wide]);
  return (
    <div
      className={"tr-map" + (wide ? " tr-wide" : "")}
      aria-label={demo ? "Sơ đồ điểm ghé minh họa" : "Sơ đồ các mốc GPS đã mở"}
    >
      <div
        className="tr-surface"
        style={{ touchAction: zoom > 1 ? "none" : "pan-y", cursor: zoom > 1 ? "grab" : "default" }}
        onPointerDown={(e) => {
          if (zoom === 1 || (e.target as Element).closest("button")) return;
          drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const clamp = (n: number, length: number) =>
            Math.max((-length * (zoom - 1)) / 2, Math.min((length * (zoom - 1)) / 2, n));
          pan({
            x: clamp(e.clientX - drag.current.x, e.currentTarget.offsetWidth),
            y: clamp(e.clientY - drag.current.y, e.currentTarget.offsetHeight),
          });
        }}
        onLostPointerCapture={() => {
          drag.current = undefined;
        }}
      >
        <div
          className="tr-plane"
          style={{
            width: zoom * 100 + "%",
            height: zoom * 100 + "%",
            transform: "translate(calc(-50% + " + offset.x + "px),calc(-50% + " + offset.y + "px))",
          }}
        >
          <svg className="tr-base" viewBox="0 0 900 510" preserveAspectRatio="none" aria-hidden>
            {demo && <Illustration />}
            {!overview && coords.length > 1 && (
              <polyline
                points={coords.map((p) => p.x + "," + p.y).join(" ")}
                fill="none"
                stroke="#3165da"
                strokeWidth="3"
                strokeDasharray="7 6"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {pins.map((pin, i) => {
            const point = coords[i];
            const same = coords.slice(0, i).filter((p) => Math.hypot(p.x - point.x, p.y - point.y) < 8).length;
            return (
              <button
                type="button"
                key={pin.event?.id ?? stopKey(pin.row)}
                className="tr-marker"
                data-marker={markerState(pin.row)}
                style={{
                  left: point.x / 9 + "%",
                  top: point.y / 5.1 + "%",
                  marginLeft: same ? ((same + 1) % 2 ? -1 : 1) * Math.ceil(same / 2) * 34 : 0,
                }}
                onClick={() => select(pin)}
                aria-label={pin.name + " · " + pin.row.s.site + " · " + pin.label}
              >
                <b>{overview ? initials(pin.name) : i + 1}</b>
                <span>{pin.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="tr-map-title">
        <LocateFixed size={15} />
        {demo ? "Sơ đồ minh họa" : "Mốc GPS · Bắc ↑"}
      </div>
      <button
        type="button"
        className="tr-expand"
        aria-label={wide ? "Thu nhỏ sơ đồ" : "Mở rộng sơ đồ"}
        onClick={() => expand(!wide)}
      >
        {wide ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
      </button>
      <div className="tr-zoom">
        <button aria-label="Phóng to" disabled={zoom >= 4} onClick={() => adjust(0.5)}>
          <Plus size={18} />
        </button>
        <button aria-label="Thu nhỏ" disabled={zoom <= 1} onClick={() => adjust(-0.5)}>
          <Minus size={18} />
        </button>
        <button aria-label="Vừa khung" onClick={fit}>
          <Crosshair size={18} />
        </button>
      </div>
      <small className="tr-map-note">
        {overview
          ? "Mốc gần nhất hoặc điểm hẹn đầu tiên"
          : demo
            ? "Thứ tự hẹn · Vị trí minh họa"
            : "Mốc đến và rời · Nối theo thời gian"}
      </small>
    </div>
  );
}
export function TrackingMap({ p, people, person, select, details }: Props) {
  const [reason, change] = useState(""),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  const [files, set] = useState<{ pin: Pin; fix: Fix }[]>([]);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const rows = person?.rows ?? people.flatMap((m) => m.rows);
  const events = rows
    .flatMap((row) => row.s.events.filter((e) => e.accuracy !== null).map((event) => ({ row, event })))
    .sort((a, b) => Date.parse(a.event.at) - Date.parse(b.event.at));
  const overview = !person;
  if (!rows.length) return <p className="tr-empty">Chưa có điểm hẹn đã duyệt. Chọn ngày khác hoặc lập tuyến.</p>;
  const pins: Pin[] = person
    ? person.rows.map((row) => ({ row, name: person.name, label: row.s.site }))
    : people.flatMap((m) => {
        const row = m.latest ?? m.rows[0];
        return row ? [{ row, name: m.name, label: m.name }] : [];
      });
  const focus = (pin: Pin) => (person ? details(pin.row) : select(pin.row.r.owner));
  if (p.demo)
    return <Diagram overview={overview} demo coords={locations(pins.length)} pins={pins} select={focus} />;
  async function load() {
    if (!person || !reason.trim() || busy) return;
    wait(true);
    say("");
    const next: { pin: Pin; fix: Fix }[] = [];
    try {
      for (const { event, row } of events) {
        if (!mounted.current) return;
        const file = await p.reveal(row.r.id, event.id, reason.trim(), true);
        if (file.position)
          next.push({
            pin: {
              row,
              event,
              name: person.name,
              label: (event.kind === "in" ? "Đến " : "Rời ") + timeText(event.at).split(" ")[0],
            },
            fix: file.position,
          });
      }
      set(next);
    } catch {
      set([]);
      say("Chưa mở được đầy đủ. Kiểm tra quyền, hạn lưu hoặc chọn từng mốc trong Lộ trình.");
    } finally {
      wait(false);
    }
  }
  if (files.length)
    return (
      <>
        <Diagram
          overview={false}
          demo={false}
          coords={project(files.map((f) => f.fix))}
          pins={files.map((f) => f.pin)}
          select={focus}
        />
        <button
          onClick={() => {
            set([]);
            change("");
          }}
        >
          Ẩn các mốc GPS
        </button>
      </>
    );
  return (
    <div className="tr-lock vt-stack">
      <LocateFixed size={30} />
      {!person ? (
        <p>Chọn một nhân viên để đối chiếu các mốc GPS đã ghi.</p>
      ) : !events.length ? (
        <p>Chưa có mốc GPS trong ngày hẹn này.</p>
      ) : (
        <>
          <b>
            {person.name} · {events.length} mốc GPS
          </b>
          <small>Chỉ mở mốc của nhân viên đã chọn. Mỗi lần mở đều được ghi nhật ký.</small>
          <label>
            Lý do xem vị trí
            <input maxLength={160} value={reason} onChange={(e) => change(e.target.value)} />
          </label>
          <button className="vt-main" disabled={!reason.trim() || busy} onClick={load}>
            {busy ? "Đang mở…" : "Mở " + events.length + " mốc GPS"}
          </button>
          {message && <p role="alert">{message}</p>}
        </>
      )}
      {person?.latest && (
        <small>
          {person.latest.s.site} · {state(person.latest.s)}
        </small>
      )}
    </div>
  );
}
