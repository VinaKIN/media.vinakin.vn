import { SiteMap, MapReview, ModePicker, placeFor, ViewMap } from "./AttendanceMap";
import { useState } from "react";
import {
  CalendarPlus,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LogIn,
  LogOut,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { organs, kinds, type Org, type Punch } from "./types";
import {
  available,
  chosen,
  direct,
  endMonth,
  monthAt,
  period,
  range,
  reviewState,
  stamp,
  units,
  weekDay,
  workday,
  mins,
  clock,
} from "./logic/calendar";
import { Badge, Drawer, field, num, Tags, uid, useHr } from "./ui";
import { evidence } from "./logic/commands";
import { visibleSites, assigned, activeSite, difference } from "./logic/projects";

export function PunchCard() {
  const { db, today, me, now, show, pending, refresh } = useHr();
  const shift = chosen(db, me, today);
  const list = [...db.punches, ...pending].filter((v) => v.employee === me.id && v.day === today);
  const [mode, setMode] = useState<boolean>();
  const trip =
    mode ??
    (list[0]?.site === "CT" || (!list[0] && (shift.site === "CT" || !!placeFor(db, me.id, "CT", today))));
  const site = trip ? "CT" : shift.site === "KHO" ? "KHO" : "VP";
  const target = placeFor(db, me.id, site, today);
  const ended = list.some((v) => v.kind === "out");
  const finish = weekDay(today) === 6 ? shift.sat : shift.end;
  const elapsed = (t: string) =>
    Math.max(
      0,
      mins(t) - mins(shift.start) - Math.max(0, Math.min(mins(t), mins(shift.resume)) - mins(shift.lunch)),
    );
  const progress = units(today, db.policy.holidays)
    ? Math.min(100, Math.round((100 * elapsed(now)) / Math.max(elapsed(finish), 1)))
    : 0;
  return (
    <>
      <section className="h-clock">
        <div className="h-row">
          <div>
            <small>
              {["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"][weekDay(today)]},{" "}
              {stamp(today)}
            </small>
            <strong>{now}</strong>
          </div>
          <span
            title="Thời gian ca đã trôi qua"
            className="h-emblem hx-progress"
            style={{
              background: "conic-gradient(var(--vk-gold) " + progress + "%,#ffffff21 0)",
            }}
          >
            <b>
              {progress}%<small>ca</small>
            </b>
          </span>
        </div>
        <p>
          <MapPin size={15} />
          {target?.name || (trip ? "Chọn điểm khi chấm" : organs[site])}
        </p>
        <small>
          {shift.name} ·{" "}
          {!units(today, db.policy.holidays)
            ? "Ngày nghỉ"
            : shift.start + " – " + (weekDay(today) === 6 ? shift.sat : shift.end)}
        </small>
        <div className="h-pair">
          {["in", "out"].map((k) => (
            <div key={k}>
              {k === "in" ? "VÀO" : "RA"} <b>{list.find((v) => v.kind === k)?.time ?? "--:--"}</b>
            </div>
          ))}
        </div>
        {ended ? (
          <MapReview v={list.find((v) => v.kind === "out")!} />
        ) : (
          <>
            <SiteMap
              name={target?.name || (trip ? "Điểm công tác dự kiến" : organs[site])}
              site={site}
              radius={target?.radius ?? db.policy.radius[site]}
            />
            <ModePicker trip={trip} change={setMode} />
          </>
        )}
        <button
          className="h-punch"
          onClick={() =>
            show(
              ended
                ? { type: "day", employee: me.id, day: today }
                : { type: "punch", mode: trip ? "trip" : "office" },
            )
          }
        >
          {ended ? (
            <>
              <CheckCircle2 />
              Xem công hôm nay
            </>
          ) : list.length ? (
            <>
              <LogOut />
              Chấm RA
            </>
          ) : (
            <>
              <LogIn />
              Chấm VÀO
            </>
          )}
        </button>
        <small>GPS, QR và ảnh mô phỏng · Không dùng cảm biến thật</small>
      </section>
      {pending.length > 0 && (
        <div className="h-note">
          {pending.length} mốc chờ đồng bộ trên máy. Chưa tính công.{" "}
          <button onClick={() => void refresh()}>Gửi lại</button>
        </div>
      )}
    </>
  );
}
export function AttendanceCalendarMobile() {
  const { db, me, today, month, switchMonth, show, go } = useHr();
  const days = range(month + "-01", endMonth(month)),
    offset = (weekDay(days[0]) + 6) % 7;
  const trips = db.forms.filter(
    (f) => f.employee === me.id && f.status === "Đã duyệt" && f.kind === "CONG_TAC" && f.to >= today,
  );
  return (
    <div className="h-two">
      <div className="h-stack">
        <PunchCard key={me.id + today} />
        <div className="h-quick">
          <ViewMap />
          <button onClick={() => show({ type: "groups" })}>Nhóm đề xuất</button>
        </div>
        <div className="h-quick">
          <button onClick={() => show({ type: "form", kind: "DI_TRE" })}>Xin đi trễ</button>
          <button onClick={() => show({ type: "form", kind: "VE_SOM" })}>Xin về sớm</button>
        </div>
        <div className="h-quick">
          <button onClick={() => show({ type: "journal" })}>Nhật ký và giờ làm</button>
          <button onClick={() => show({ type: "projects" })}>Công trình của tôi</button>
        </div>
        <div className="h-quick">
          <button onClick={() => show({ type: "form", kind: "NGHI_PHEP" })}>
            <CalendarPlus size={18} />
            Đề xuất nghỉ
          </button>
          <button onClick={() => show({ type: "form", kind: "CAP_NHAT_CONG" })}>
            <Clock3 size={18} />
            Giải trình công
          </button>
        </div>
        <button className="h-line h-box" onClick={() => go("leaves")}>
          <div>
            <small>Phép năm còn lại</small>
            <b>{num(available(db, me))} ngày</b>
          </div>
          <ChevronRight size={16} />
        </button>
        {trips.map((f) => (
          <button className="h-line h-box" key={f.id} onClick={() => show({ type: "thread", id: f.id })}>
            Công tác · {stamp(f.from)} · {f.project}
          </button>
        ))}
      </div>
      <section className="h-box h-pad">
        <div className="h-row">
          <h3>Tháng {stamp(month + "-01").slice(3)}</h3>
          <div className="h-wrap">
            <button aria-label="Tháng trước" onClick={() => switchMonth(monthAt(month, -1))}>
              <ChevronLeft size={16} />
            </button>
            <button onClick={() => switchMonth(period(today))}>Hôm nay</button>
            <button aria-label="Tháng sau" onClick={() => switchMonth(monthAt(month, 1))}>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
        <div className="h-calendar">
          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((k) => (
            <small key={k}>{k}</small>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <span key={i} />
          ))}
          {days.map((d) => {
            const r = workday(db, me, d, today);
            return (
              <button
                key={d}
                aria-label={stamp(d) + " · " + r.status}
                aria-current={d === today ? "date" : undefined}
                data-state={
                  r.pending || r.missing || r.late || r.early
                    ? "alert"
                    : r.leave
                      ? "leave"
                      : !r.scheduled
                        ? "off"
                        : r.depart
                          ? "good"
                          : r.arrive
                            ? "in"
                            : ""
                }
                onClick={() => show({ type: "day", employee: me.id, day: d })}
              >
                <b>{+d.slice(-2)}</b>
                <span>{r.arrive || (!r.scheduled ? "Nghỉ" : r.leave ? "Phép" : "")}</span>
                <span>{r.depart || (r.missing || r.pending ? "Xem" : "")}</span>
              </button>
            );
          })}
        </div>
        <div className="h-wrap h-key">
          <span>VÀO</span>
          <span>RA</span>
          <span>Cần xem</span>
        </div>
        <p>Chọn một ngày để xem mốc và gửi giải trình.</p>
      </section>
    </div>
  );
}
export function PunchForm() {
  const { me, today, db, now, save, pending, notice, overlay } = useHr();
  const shift = chosen(db, me, today),
    arrived = [...db.punches, ...pending].find(
      (v) => v.employee === me.id && v.day === today && v.kind === "in",
    );
  const trip = overlay?.mode === "trip";
  const [site, choose] = useState<Org>(trip ? "CT" : shift.site === "KHO" ? "KHO" : "VP"),
    [method, via] = useState<Punch["method"]>("GPS"),
    [test, simulate] = useState("ok"),
    [photo, snap] = useState(false),
    [scan, read] = useState(0);
  const sites = visibleSites(db, me.id).filter((s) => s.site === site);
  const [point, selectPoint] = useState(placeFor(db, me.id, site, today)?.id ?? "");
  const selected = sites.find((p) => p.id === point);
  const unplanned = trip && (!selected || !activeSite(selected, today) || !assigned(db, me.id, point, today));
  const radius = selected?.radius ?? db.policy.radius[site];
  const distance = test === "far" ? radius + 75 : Math.min(24, Math.floor(radius / 2)),
    accuracy = test === "weak" ? db.policy.accuracy + 30 : 8;
  const offline = !navigator.onLine || test === "offline",
    qr = method !== "GPS";
  const time = arrived && now <= arrived.time ? clock(Math.min(mins(arrived.time) + 1, 1439)) : now;
  return (
    <Drawer
      title={arrived ? "Ghi nhận RA" : "Ghi nhận VÀO"}
      submit={offline ? "Lưu chờ gửi" : "Xác nhận " + (arrived ? "RA" : "VÀO")}
      onSubmit={(d) => {
        if (qr && (!scan || (method === "QR động" && Date.now() - scan >= 60000)))
          return notice("Mã chưa quét hoặc đã hết hạn. Hãy quét lại mã mẫu.");
        if (!photo && test !== "noPhoto") return notice("Chụp ảnh mẫu trước khi xác nhận.");
        const v: Punch = {
          id: uid(),
          employee: me.id,
          kind: arrived ? "out" : "in",
          day: today,
          time: field(d, "time"),
          method,
          site,
          photo,
          distance,
          accuracy,
          mode: trip ? "trip" : "office",
          explanation: field(d, "explanation"),
          issues: [],
          created: new Date().toISOString(),
          offline,
          project: field(d, "project"),
        };
        const issues = evidence(db, v);
        void save(
          { action: "punch", punch: v },
          offline
            ? "Đã lưu chờ trên máy. Khi gửi lại sẽ cần quản lý kiểm tra."
            : issues.length
              ? "Đã ghi, chờ quản lý xem · " + issues.join(", ")
              : "Đã ghi " + (arrived ? "RA " : "VÀO ") + v.time,
        );
      }}
    >
      <SiteMap
        name={selected?.name || point || organs[site]}
        site={site}
        radius={radius}
        record={{ distance, accuracy }}
      />
      <div className="h-row">
        <Badge
          text={
            distance > radius
              ? "Ngoài bán kính"
              : accuracy > db.policy.accuracy
                ? "GPS yếu"
                : "Trong vùng mẫu"
          }
        />
        <button
          type="button"
          onClick={() => {
            simulate("ok");
            snap(false);
            read(0);
          }}
        >
          Đo lại mẫu
        </button>
      </div>
      <small>GPS và ảnh mô phỏng · Chỉ ghi mốc khi xác nhận.</small>
      <div className="h-fields">
        <label>
          Địa điểm
          <select
            value={site}
            onChange={(e) => {
              choose(e.target.value as Org);
              selectPoint(placeFor(db, me.id, e.target.value as Org, today)?.id ?? "");
              snap(false);
              read(0);
            }}
          >
            {Object.entries(organs)
              .filter(([k]) => (trip ? k === "CT" : k !== "CT"))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
        </label>
        <label>
          Giờ mô phỏng
          <input type="time" name="time" defaultValue={time} required />
        </label>
      </div>
      {(site === "CT" || sites.length > 0) && (
        <label>
          Mã điểm hoặc công trình
          <input
            name="project"
            list="hr-points"
            value={point}
            onChange={(e) => {
              selectPoint(e.target.value.trim().toUpperCase());
              snap(false);
              read(0);
            }}
            required={site === "CT"}
          />
          <datalist id="hr-points">
            {sites.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </datalist>
          {selected && (
            <small>
              {selected.name} · {selected.radius} m ·{" "}
              {activeSite(selected, today) && assigned(db, me.id, point, today)
                ? "Đã phân công"
                : "Cần xác minh"}
            </small>
          )}
        </label>
      )}
      {unplanned && (
        <label>
          Công tác phát sinh · Lý do xác minh
          <textarea
            name="explanation"
            placeholder="Điểm đến, công việc và người giao"
            maxLength={400}
            required
          />
        </label>
      )}
      {selected && (
        <small>
          {[selected.address, selected.customer, selected.order, selected.item].filter(Boolean).join(" · ")}
        </small>
      )}
      <div className="h-tabs">
        {(["GPS", "QR tĩnh", "QR động"] as const).map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={method === m}
            onClick={() => {
              via(m);
              read(0);
            }}
          >
            {m === "GPS" ? <MapPin size={16} /> : <QrCode size={16} />}
            {m}
          </button>
        ))}
      </div>
      {qr && (
        <button type="button" onClick={() => read(Date.now())}>
          <QrCode size={20} />
          {scan ? "Đã quét · " + (selected?.qr ?? site) + " · Quét lại" : "Quét mã mẫu tại điểm"}
          {method === "QR động" ? " · 60 giây" : ""}
        </button>
      )}
      <label>
        Tình huống thử
        <select
          value={test}
          onChange={(e) => {
            simulate(e.target.value);
            snap(false);
          }}
        >
          <option value="ok">Đúng vị trí</option>
          <option value="far">Ngoài bán kính GPS</option>
          <option value="weak">GPS yếu</option>
          <option value="noPhoto">Máy ảnh không khả dụng</option>
          <option value="offline">Mất mạng</option>
        </select>
      </label>
      <p>
        <Smartphone size={16} /> {me.device} · Bán kính {radius} m
      </p>
      {test !== "noPhoto" ? (
        <button className="h-drop" type="button" onClick={() => snap(true)}>
          {photo ? (
            <>
              <ShieldCheck size={30} />
              Đã chụp ảnh mẫu · Chụp lại
            </>
          ) : (
            <>
              <Camera size={30} />
              Chụp ảnh trực tiếp mẫu
            </>
          )}
        </button>
      ) : (
        <p className="h-warn">Thiếu ảnh. Mốc được chuyển quản lý đối chiếu.</p>
      )}
    </Drawer>
  );
}
export function DayDetail() {
  const { today, staff, overlay, db, show, me } = useHr();
  const p = staff.find((p) => p.id === overlay?.employee);
  if (!p) return null;
  const d = overlay?.day ?? today,
    r = workday(db, p, d, today);
  return (
    <Drawer title={stamp(d) + " · " + p.name}>
      <Tags p={p} shift={r.shift.id} />
      {difference(db, r) && (
        <div className="h-note">
          Excel · {difference(db, r)?.x.start || "—"} – {difference(db, r)?.x.end || "—"} ·{" "}
          {difference(db, r)?.mismatch ? "Chênh lệch" : "Khớp"}
        </div>
      )}
      {p.id === me.id && (
        <button type="button" onClick={() => show({ type: "journal", day: d })}>
          Xem nhật ký và phân bổ giờ
        </button>
      )}
      <div className="h-row">
        <Badge text={r.status} />
        <b>
          {r.minutes} phút · {num(r.credit)} công
        </b>
      </div>
      <p>
        {r.shift.name} · {r.shift.start} – {weekDay(d) === 6 ? r.shift.sat : r.shift.end}
      </p>
      {r.items.map((v) => (
        <button
          type="button"
          className="h-line"
          key={v.id}
          onClick={() => show({ type: "review", id: v.id })}
        >
          <div>
            <b>
              {v.kind === "in" ? "VÀO" : "RA"} · {v.time}
            </b>
            <small>
              {v.method} · {organs[v.site]}
            </small>
          </div>
          <Badge text={reviewState(db, v)} />
          <ChevronRight size={16} />
        </button>
      ))}
      {!r.items.length && <p>Chưa có mốc Vào/Ra.</p>}
      {r.fix && (
        <div className="h-note">
          Điều chỉnh đã duyệt · {r.fix.start} – {r.fix.end}. Giữ nguyên mốc gốc.
        </div>
      )}
      {r.forms.map((f) => (
        <button type="button" key={f.id} onClick={() => show({ type: "thread", id: f.id })}>
          {kinds[f.kind]} · {f.status}
        </button>
      ))}
      {p.id === me.id && (
        <div className="h-wrap">
          <button type="button" onClick={() => show({ type: "form", day: d, kind: "NGHI_PHEP" })}>
            Đề xuất nghỉ
          </button>
          <button
            className="h-main"
            type="button"
            onClick={() => show({ type: "form", day: d, kind: "CAP_NHAT_CONG" })}
          >
            Đề nghị cập nhật công
          </button>
        </div>
      )}
    </Drawer>
  );
}
export function Review() {
  const { db, overlay, label, save, me, staff, go } = useHr();
  const v = db.punches.find((p) => p.id === overlay?.id),
    p = staff.find((p) => p.id === v?.employee);
  if (!p || !v) return null;
  const review = db.reviews.find((r) => r.id === v.id);
  const allowed = direct(p, me.id) && !review && v.issues.length > 0;
  return (
    <Drawer
      title="Đối chiếu mốc chấm công"
      submit="Xác nhận quyết định"
      onSubmit={
        allowed
          ? (d) =>
              void save({
                action: "review",
                id: v.id,
                why: field(d, "why"),
                accept: field(d, "choice") === "yes",
              })
          : undefined
      }
    >
      <div className="h-row">
        <h3>{p.name}</h3>
        <Badge text={reviewState(db, v)} />
      </div>
      <p>
        {stamp(v.day)} · {v.kind === "in" ? "VÀO" : "RA"} {v.time}
      </p>
      <MapReview v={v} />
      {v.explanation && <div className="h-note">Giải trình · {v.explanation}</div>}
      <p>
        {v.method} · {organs[v.site]} {v.project} · Cách {v.distance} m · Sai số {v.accuracy} m
      </p>
      <p>
        {v.photo ? "Đã ghi ảnh mẫu" : "Thiếu ảnh"} · {v.offline ? "Ngoại tuyến" : "Trực tuyến"}
      </p>
      {v.issues.length > 0 && (
        <div className="h-warn">
          {v.issues.join(" · ")}
          {v.issues.includes("Ngoài bán kính GPS") && (
            <button
              type="button"
              onClick={() =>
                go("logs", {
                  from: v.day,
                  to: v.day,
                  status: "Ngoài bán kính GPS",
                })
              }
            >
              Lọc mốc ngoài GPS
            </button>
          )}
        </div>
      )}
      {review && (
        <p>
          {label(review.by)} · {review.why}
        </p>
      )}
      {allowed && (
        <>
          <label>
            Quyết định
            <select name="choice">
              <option value="yes">Công nhận</option>
              <option value="no">Từ chối</option>
            </select>
          </label>
          <label>
            Lý do
            <input name="why" required maxLength={90} />
          </label>
        </>
      )}
      <small>GPS hỗ trợ đối chiếu và có thể sai lệch. Mốc gốc luôn được giữ nguyên.</small>
    </Drawer>
  );
}
