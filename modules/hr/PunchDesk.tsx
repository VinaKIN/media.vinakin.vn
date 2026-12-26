import { useId, useState } from "react";
import {
  BadgeCheck,
  Camera,
  CameraOff,
  ChevronRight,
  Clock3,
  LocateFixed,
  MapPin,
  Search,
  ShieldCheck,
  Smartphone,
  UsersRound,
} from "lucide-react";
import { organs, type Punch } from "./types";
import { reviewState, scheduleOn, stamp, dateAt } from "./logic/calendar";
import { maySeeProof, canVerifyPunch, proofUntil, receiptFor } from "./logic/punch-proof";
import { fold } from "./logic/import";
import { MapReview } from "./AttendanceMap";
import { Avatar, Badge, Empty, useHr } from "./ui";

export function SampleFrame({ time, site }: { time: string; site: Punch["site"] }) {
  const id = useId().replaceAll(":", "");
  return (
    <div className="vk-frame">
      <svg
        viewBox="0 0 300 164"
        role="img"
        aria-label="Ảnh minh họa tại điểm chấm công, không phải ảnh nhân viên thật"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id={id + "sky"} x2="0.5" y2="1">
            <stop stopColor="#91c6ed" />
            <stop offset="1" stopColor="#e1eef4" />
          </linearGradient>
          <linearGradient id={id + "shirt"} x2=".7" y2=".7">
            <stop stopColor="#2b7dd1" />
            <stop offset="1" stopColor="#10315f" />
          </linearGradient>
        </defs>
        <rect width="300" height="164" fill={"url(#" + id + "sky)"} />
        <path d="M0 27L108 2V164H0ZM202 0L300 30V164H202Z" fill="#628aa6" />
        <path d="M0 112L108 99V164H0ZM202 90L300 112V164H202Z" fill="#38637d" />
        <g fill="none" stroke="#d5e6ee" strokeWidth="4">
          <path d="M16 23V164M53 14V164M92 5V164M211 3V164M250 15V164M288 28V164M0 54L108 33M0 89L108 72M0 128L108 115M202 37L300 62M202 71L300 95M202 110L300 130" />
        </g>
        <path d="M83 164Q88 132 121 126L150 120L180 126Q215 132 219 164Z" fill={"url(#" + id + "shirt)"} />
        <path d="M132 104L131 126L150 144L168 126L167 103Z" fill="#cc855d" />
        <path d="M112 69Q110 23 150 24Q193 24 188 73L184 88H116Z" fill="#16304b" />
        <ellipse cx="116" cy="82" rx="7" ry="10" fill="#e9a67b" />
        <ellipse cx="184" cy="82" rx="7" ry="10" fill="#e9a67b" />
        <path
          d="M117 63Q150 32 183 63L180 93Q177 109 157 118Q150 121 143 118Q123 109 120 93Z"
          fill="#f9bd91"
        />
        <path d="M117 70Q138 69 151 51Q162 64 184 66V44H117Z" fill="#16304b" />
        <g stroke="#26384c" fill="none" strokeWidth="2.6" strokeLinecap="round">
          <path d="M129 75l9-1m24 0l9 1M134 82v2m32-2v2M143 101q7 5 14 0" />
        </g>
        <path d="M121 126L132 119L150 144L168 119L180 126L165 151L150 144L134 151Z" fill="#5597d7" />
        {site !== "VP" && (
          <>
            <path d="M109 58Q109 17 150 17Q191 17 191 58Z" fill="#ffbf38" />
            <path d="M142 18H158L155 48H145Z" fill="#ffd874" />
            <rect x="104" y="51" width="92" height="11" rx="5" fill="#f9ab17" />
            <path d="M108 131L115 164M192 131L185 164" stroke="#dce668" strokeWidth="10" />
          </>
        )}
        <path
          d="M12 28V12H29M271 12H288V28M12 136V152H29M271 152H288V136"
          stroke="white"
          strokeWidth="2"
          fill="none"
        />
      </svg>
      <span>
        <Camera size={14} />
        Ảnh mô phỏng
      </span>
      <b>{time}</b>
    </div>
  );
}
export function PunchReceipt({ v }: { v: Punch }) {
  const { db, me, today, save, busy, role } = useHr();
  const [reason, edit] = useState(""),
    [logged, grant] = useState("");
  if (!maySeeProof(db, me.id, v, today)) return <Empty>Bạn không có quyền xem phiếu này.</Empty>;
  const key = me.id + "/" + v.id + "/" + today;
  if (role === "hr" && v.employee !== me.id && logged !== key)
    return (
      <section className="h-stack vk-proof-gate">
        <ShieldCheck size={34} />
        <b>Đối soát của Nhân sự</b>
        <small>Hệ thống ghi lại người xem, thời điểm, mã mốc và lý do.</small>
        <label>
          Lý do xem phiếu *
          <input
            maxLength={90}
            value={reason}
            placeholder="Ví dụ, đối chiếu mốc ngoài vùng"
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={busy || !reason.trim()}
          className="h-main"
          onClick={async () => {
            if (
              await save(
                { action: "viewProof", id: v.id, note: reason.trim() },
                "Đã ghi nhật ký đối soát.",
                true,
              )
            )
              grant(key);
          }}
        >
          Mở phiếu và ghi nhật ký
        </button>
      </section>
    );
  const record = receiptFor(db, me.id, v.id, today);
  const until = proofUntil(v);
  if (today >= until)
    return (
      <div className="h-note">
        Mốc {v.id} · {stamp(v.day)} · {v.time}. Ảnh và vị trí đã hết hạn hiển thị từ {stamp(until)}. Số công
        được giữ nguyên.
      </div>
    );
  const point = record.pointName || v.project || organs[v.site];
  const decision = db.reviews.find((r) => r.id === v.id);
  return (
    <section className="vk-receipt">
      <div className="h-row">
        <b>
          {v.kind === "in" ? "VÀO" : "RA"} · {v.time} · {stamp(v.nextDay ? dateAt(v.day, 1) : v.day)}
        </b>
        <Badge text={reviewState(db, v)} />
      </div>
      <div className="vk-images">
        {v.photo ? (
          <SampleFrame time={v.time} site={v.site} />
        ) : (
          <div className="vk-noimage">
            <CameraOff size={28} />
            Thiếu ảnh tại điểm
          </div>
        )}
        <MapReview v={v} />
      </div>
      <dl className="vk-receipt-info">
        <dt>
          <MapPin size={15} />
          Điểm chấm
        </dt>
        <dd>{point}</dd>
        <dt>
          <LocateFixed size={15} />
          GPS
        </dt>
        <dd>
          {v.distance} m{v.radius ? " / " + v.radius + " m" : ""} · ±{v.accuracy} m
        </dd>
        <dt>
          <Smartphone size={15} />
          Mã máy
        </dt>
        <dd>{v.device ?? "Chưa có mã máy"}</dd>
        <dt>
          <BadgeCheck size={15} />
          Mã mốc
        </dt>
        <dd>{v.id}</dd>
      </dl>
      <small>
        {v.method} · {v.offline ? "Gửi bù ngoại tuyến" : "Trực tuyến"} · Dữ liệu mô phỏng
      </small>
      {v.issues.length > 0 && (
        <div className="h-warn">
          {v.issues.join(" · ")}
          {!decision && <p>Chưa tính công, chờ quản lý kiểm tra.</p>}
        </div>
      )}
      <small>Ảnh và vị trí hết hạn hiển thị vào {stamp(until)} · Mô phỏng 12 tháng.</small>
      {v.explanation && <p>Giải trình · {v.explanation}</p>}
      {db.proofNotes
        ?.filter((x) => x.id === v.id)
        .map((x, i) => (
          <p key={i}>
            {x.by} · {stamp(x.at)} · {x.text}
          </p>
        ))}
      {decision && (
        <p>
          {decision.accept ? "Công nhận" : "Từ chối"} · {decision.why}
        </p>
      )}
    </section>
  );
}
export function PunchDesk() {
  const { db, staff, me, today, show, go, filter, filterBy } = useHr();
  const [query, search] = useState(""),
    [current, choose] = useState("");
  const day = filter.from || today;
  const rows = staff
    .filter((p) => p.id !== me.id)
    .map((p) => {
      const items = db.punches.filter(
        (v) => v.employee === p.id && v.day === day && maySeeProof(db, me.id, v, today),
      );
      const shift = scheduleOn(db, p, day).shift;
      const pending = items.find((v) => reviewState(db, v) === "Chờ duyệt");
      const alert = items.some((v) => v.issues.length > 0);
      return { p, items, shift, pending, alert };
    })
    .filter(
      (x) =>
        (!filter.shift || x.shift.id === filter.shift) &&
        fold([x.p.name, x.p.code, x.p.id].join(" ")).includes(fold(query)),
    );
  const flags = [
    ["all", "Nhân viên", rows.length],
    ["waiting", "Chờ xác minh", rows.filter((x) => x.pending).length],
    ["issues", "Bất thường", rows.filter((x) => x.alert).length],
    ["empty", "Chưa có mốc", rows.filter((x) => !x.items.length).length],
  ] as const;
  const group = filter.status || "all";
  const list = rows
    .filter((x) =>
      group === "waiting"
        ? x.pending
        : group === "issues"
          ? x.alert
          : group === "empty"
            ? !x.items.length
            : true,
    )
    .sort(
      (a, b) =>
        Number(!!b.pending) - Number(!!a.pending) ||
        b.items.length - a.items.length ||
        a.p.name.localeCompare(b.p.name, "vi"),
    );
  const selected = list.find((x) => x.p.id === current || x.items.some((v) => v.id === current)) ?? list[0];
  const v = selected?.items.find((i) => i.id === current) ?? selected?.pending ?? selected?.items.at(-1);
  return (
    <div className="vk-desk">
      <div className="vk-workbar">
        <div>
          <UsersRound size={19} />
          <h2>Đối chiếu theo ca</h2>
        </div>
        <input
          aria-label="Ngày chấm công"
          type="date"
          value={day}
          max={today}
          onChange={(e) => {
            const d = e.target.value || today;
            filterBy({ from: d, to: d });
            choose("");
          }}
        />
        <select
          aria-label="Lọc ca làm việc"
          value={filter.shift}
          onChange={(e) => filterBy({ shift: e.target.value })}
        >
          <option value="">Tất cả ca</option>
          {db.shifts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => go("punch", { status: "mine" })}>
          <Clock3 size={16} />
          Chấm công của tôi
        </button>
      </div>
      <div className="vk-counts">
        {flags.map(([id, title, n]) => (
          <button
            type="button"
            key={id}
            aria-pressed={id === group}
            onClick={() => filterBy({ status: id === "all" ? "" : id })}
          >
            <span>{title}</span>
            <b>{n}</b>
          </button>
        ))}
      </div>
      <div className="vk-inspect">
        <section className="h-box vk-roster">
          <label className="vk-filter">
            <Search size={17} />
            <input
              type="search"
              aria-label="Tìm trong danh sách chấm công"
              placeholder="Tên hoặc mã nhân viên"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="vk-rows">
            {!list.length && <Empty>Không có nhân viên phù hợp. Thử chọn ca hoặc trạng thái khác.</Empty>}
            {list.map((x) => (
              <button
                type="button"
                className="vk-worker"
                key={x.p.id}
                aria-pressed={x === selected}
                onClick={() => choose(x.p.id)}
              >
                <Avatar p={x.p} />
                <span>
                  <b>{x.p.name}</b>
                  <small>
                    {x.shift.name} · {x.p.id}
                  </small>
                </span>
                <span>
                  {x.items.find((i) => i.kind === "in")?.time || "—"} /{" "}
                  {x.items.find((i) => i.kind === "out")?.time || "—"}
                  <small data-warn={!!x.pending}>
                    {x.pending
                      ? "Chờ xác minh"
                      : x.items.length
                        ? reviewState(db, x.items.at(-1)!)
                        : "Chưa có mốc"}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </section>
        <aside className="h-box h-pad vk-proof-panel">
          {selected ? (
            <>
              <div className="h-row">
                <h3>{selected.p.name}</h3>
                <small>{selected.shift.name}</small>
              </div>
              <div className="h-tabs">
                {selected.items.map((i) => (
                  <button type="button" key={i.id} aria-pressed={v === i} onClick={() => choose(i.id)}>
                    {i.kind === "in" ? "Vào" : "Ra"} · {i.time}
                  </button>
                ))}
              </div>
              {v ? (
                <>
                  <PunchReceipt key={v.id} v={v} />
                  {canVerifyPunch(db, me.id, v, today) && reviewState(db, v) === "Chờ duyệt" && (
                    <button
                      type="button"
                      className="h-main"
                      onClick={() => show({ type: "review", id: v.id })}
                    >
                      <ShieldCheck size={16} />
                      Xác minh mốc
                    </button>
                  )}
                </>
              ) : (
                <Empty>Chưa ghi nhận mốc trong ngày này.</Empty>
              )}
              <button type="button" onClick={() => show({ type: "day", day, employee: selected.p.id })}>
                Xem chi tiết ngày
                <ChevronRight size={15} />
              </button>
            </>
          ) : (
            <Empty>Chọn nhân viên để đối chiếu.</Empty>
          )}
        </aside>
      </div>
    </div>
  );
}
