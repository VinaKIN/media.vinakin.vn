import { SiteMap, MapReview, ModePicker, placeFor, ViewMap } from "./AttendanceMap";
import { useState, useSyncExternalStore } from "react";
import { PunchDesk, PunchReceipt, SampleFrame } from "./PunchDesk";
import { ShiftClock, MyWeek } from "./MyWeek";
import { punchWindow, containsTime } from "./logic/shift-plans";
import { deviceId } from "./logic/operations";
import { canVerifyPunch, maySeeProof } from "./logic/punch-proof";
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
  endMonth,
  monthAt,
  period,
  range,
  reviewState,
  stamp,
  punchDay,
  progressOf,
  scheduleOn,
  weekDay,
  workday,
  mins,
  clock,
} from "./logic/calendar";
import { Badge, Drawer, field, num, Tags, uid, useHr } from "./ui";
import { evidence } from "./logic/commands";
import { OvertimeParts } from "./OvertimeView";
import { extraNames } from "./AttendanceTools";
import { rulesOn } from "./logic/rules";
import { visibleSites, assigned, activeSite, difference } from "./logic/projects";

export function PunchCard() {
  const { db, today: current, me, now, show, pending, refresh } = useHr();
  const today = punchDay(db, me, current, now, pending);
  const plan = scheduleOn(db, me, today);
  const { shift } = plan;
  const list = [...db.punches, ...pending].filter((v) => v.employee === me.id && v.day === today);
  const [mode, setMode] = useState<boolean>();
  const trip =
    mode ??
    (list[0]?.site === "CT" || (!list[0] && (shift.site === "CT" || !!placeFor(db, me.id, "CT", today))));
  const site = trip ? "CT" : shift.site === "KHO" ? "KHO" : "VP";
  const target = placeFor(db, me.id, site, today);
  const ended = list.some((v) => v.kind === "out");
  const progress = progressOf(plan, now, today !== current);
  const day = workday(db, me, today, current);
  const frame = punchWindow(shift, plan.short, list.length ? "out" : "in");
  const status = pending.some((v) => v.day === today)
    ? "Đang chờ đồng bộ"
    : list.some((v) => reviewState(db, v) === "Chờ duyệt")
      ? "Đang chờ xác minh"
      : ended
        ? "Đã có hai mốc"
        : day.leave && day.leave >= day.scheduled
          ? "Có đơn nghỉ đã duyệt"
          : !plan.scheduled
            ? "Ngoài lịch làm việc"
            : list.length
              ? "Đã ghi Vào"
              : frame && !containsTime(frame, now)
                ? "Ngoài khung chấm"
                : "Sẵn sàng chấm";
  const radius = target?.radius ?? plan.policy.radius[site];
  return (
    <>
      <section className="h-clock">
        <div className="h-row">
          <div>
            <small className="cc-caption">
              {shift.name}
              {today !== current && " · " + stamp(today)}
            </small>
            <strong>{now}</strong>
            <small>
              {!plan.scheduled ? "Ngày nghỉ" : shift.start + " – " + (plan.short ? shift.sat : shift.end)}
            </small>
          </div>
          <ShiftClock now={now} progress={progress} />
        </div>
        <p>
          <MapPin size={15} />
          {target?.name || (trip ? "Chọn điểm khi chấm" : organs[site])}
        </p>
        {frame && !ended && (
          <small>
            Khung {list.length ? "Ra" : "Vào"} · {frame.join(" – ")}
            {!containsTime(frame, now) ? " · Ngoài khung" : ""}
          </small>
        )}
        <div className="vk-sensors">
          <span>
            <MapPin size={14} />
            GPS mẫu · {radius} m
          </span>
          <span>
            <Smartphone size={14} />
            {me.device}
          </span>
        </div>
        <div className="h-pair">
          {["in", "out"].map((k) => (
            <button
              type="button"
              key={k}
              disabled={!db.punches.some((p) => p.employee === me.id && p.day === today && p.kind === k)}
              onClick={() => show({ type: "review", id: list.find((p) => p.kind === k)?.id })}
            >
              {k === "in" ? "VÀO" : "RA"} <b>{list.find((v) => v.kind === k)?.time ?? "--:--"}</b>
            </button>
          ))}
        </div>
        {ended ? (
          <MapReview v={list.find((v) => v.kind === "out")!} />
        ) : (
          <>
            <SiteMap
              name={target?.name || (trip ? "Điểm công tác dự kiến" : organs[site])}
              site={site}
              radius={target?.radius ?? plan.policy.radius[site]}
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
        <small>{status} · GPS, QR và ảnh mô phỏng</small>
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
function watchWidth(notify: () => void) {
  const media = window.matchMedia("(min-width: 1024px)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
export function AttendanceCalendarMobile() {
  const desktop = useSyncExternalStore(
    watchWidth,
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
  const { role, filter, me } = useHr();
  const desk = desktop && (role === "manager" || role === "hr");
  if (desk && filter.status !== "mine" && filter.status !== "calendar") return <PunchDesk key={me.id} />;
  return <MyAttendance calendar={filter.status === "calendar"} />;
}
function MyAttendance({ calendar }: { calendar: boolean }) {
  const { db, me, today, month, switchMonth, show, go } = useHr();
  const days = range(month + "-01", endMonth(month)),
    offset = (weekDay(days[0]) + 6) % 7;
  const trips = db.forms.filter(
    (f) => f.employee === me.id && f.status === "Đã duyệt" && f.kind === "CONG_TAC" && f.to >= today,
  );
  return (
    <div className={"h-two vk-mytime" + (calendar ? " vk-cal-only" : "")}>
      <div className="h-stack">
        <PunchCard key={me.id + today} />
        <div className="vk-myshortcuts">
          <button onClick={() => show({ type: "form", kind: "CAP_NHAT_CONG", day: today })}>
            Giải trình công
          </button>
          {!db.system?.hidden.includes("logs") && (
            <button onClick={() => go("logs")}>Lịch sử chấm công</button>
          )}
        </div>
        <div className="h-stack vk-extra">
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
              <b>{num(available(db, me, today))} ngày</b>
            </div>
            <ChevronRight size={16} />
          </button>
          {trips.map((f) => (
            <button className="h-line h-box" key={f.id} onClick={() => show({ type: "thread", id: f.id })}>
              Công tác · {stamp(f.from)} · {f.project}
            </button>
          ))}
        </div>
      </div>
      {!calendar && <MyWeek />}
      {calendar && (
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
      )}
    </div>
  );
}
export function PunchForm() {
  const { me, today: current, db, now, save, pending, notice, overlay, show } = useHr();
  const today = punchDay(db, me, current, now, pending);
  const { shift, policy, options } = scheduleOn(db, me, today),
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
  const qrCode = options.qrCodes.find((q) => q.site === point),
    token = qrCode?.token ?? selected?.qr ?? site;
  const [tablet, setTablet] = useState(false);
  const [entryTime, changeTime] = useState("");
  const approved = db.forms.filter(
    (f) =>
      f.employee === me.id &&
      f.kind === "CONG_TAC" &&
      f.status === "Đã duyệt" &&
      f.from <= today &&
      f.to >= today,
  );
  const tripApproved = approved.some((f) => f.project === point);
  const unplanned =
    trip &&
    !tripApproved &&
    (!selected || !activeSite(selected, today) || !assigned(db, me.id, point, today));
  const radius = selected?.radius ?? policy.radius[site];
  const distance = test === "far" ? radius + 75 : Math.min(24, Math.floor(radius / 2)),
    accuracy = test === "weak" ? policy.accuracy + 30 : 8;
  const offline = !navigator.onLine || test === "offline",
    qr = method !== "GPS";
  const time =
    today === current && arrived && now <= arrived.time ? clock(Math.min(mins(arrived.time) + 1, 1439)) : now;
  return (
    <Drawer
      title={arrived ? "Ghi nhận RA" : "Ghi nhận VÀO"}
      submit={offline ? "Lưu chờ gửi" : "Xác nhận " + (arrived ? "RA" : "VÀO")}
      onSubmit={(d) => {
        const captured = new Date();
        if (qr && (!scan || (method === "QR động" && captured.getTime() - scan >= 60000)))
          return notice("Mã chưa quét hoặc đã hết hạn. Hãy quét lại mã mẫu.");
        if (!photo && test !== "noPhoto") return notice("Chụp ảnh mẫu trước khi xác nhận.");
        if (unplanned) return notice("Chọn đơn công tác đã duyệt hoặc điểm được phân công.");
        const v: Punch = {
          id: uid(),
          employee: me.id,
          device: deviceId(db, me) || "CHUA-DANG-KY",
          kind: arrived ? "out" : "in",
          day: today,
          time: field(d, "time"),
          method,
          channel: tablet ? "tablet" : window.matchMedia("(max-width: 767px)").matches ? "phone" : "web",
          qrToken: qr ? token : undefined,
          proof: (["wifi", "face", "document"] as const).filter((k) => d.has(k)),
          site,
          photo,
          distance,
          accuracy,
          mode: trip ? "trip" : "office",
          explanation: field(d, "explanation"),
          issues: [],
          created: captured.toISOString(),
          offline,
          project: field(d, "project"),
        };
        const issues = evidence(db, v);
        if (issues.length && !v.explanation?.trim())
          return notice("Nhập ghi chú để quản lý kiểm tra · " + issues.join(", "));
        void save(
          { action: "punch", punch: v },
          offline
            ? "Đã lưu chờ trên máy. Khi gửi lại sẽ cần quản lý kiểm tra."
            : issues.length
              ? "Đã ghi, chờ quản lý xem · " + issues.join(", ")
              : "Đã ghi " + (arrived ? "RA " : "VÀO ") + v.time,
        ).then((next) => {
          if (next?.punches.some((i) => i.id === v.id)) show({ type: "review", id: v.id });
        });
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
            distance > radius ? "Ngoài bán kính" : accuracy > policy.accuracy ? "GPS yếu" : "Trong vùng mẫu"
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
      {photo && test !== "noPhoto" && <SampleFrame site={site} time={entryTime || time} />}
      {test !== "noPhoto" ? (
        <button
          className="h-drop"
          type="button"
          onClick={() => {
            changeTime(entryTime || time);
            snap(true);
          }}
        >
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
      <details className="vk-options" open={trip || undefined}>
        <summary>
          {trip ? "Chọn điểm công tác" : "Thay điểm, giờ hoặc tình huống thử"} · {entryTime || time}
        </summary>
        <div className="h-stack">
          {options.tablet && (
            <label className="h-check">
              <input type="checkbox" checked={tablet} onChange={(e) => setTablet(e.target.checked)} />
              Máy tính bảng mẫu tại {options.tabletSite}
            </label>
          )}
          {(["document", "wifi", "face"] as const).map(
            (k) =>
              options.methods[k] && (
                <label key={k} className="h-check">
                  <input type="checkbox" name={k} />
                  {extraNames[k]}
                </label>
              ),
          )}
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
              <input
                type="time"
                name="time"
                value={entryTime || time}
                onChange={(e) => {
                  changeTime(e.target.value);
                  snap(false);
                }}
                required
              />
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
                {approved
                  .filter((f) => !sites.some((p) => p.id === f.project))
                  .map((f) => (
                    <option key={f.id} value={f.project}>
                      Đơn {f.id}
                    </option>
                  ))}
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
            <div className="h-warn">Chọn mã công trình được phân công hoặc có đơn công tác đã duyệt.</div>
          )}
          {tripApproved && <small>Đã có đơn công tác được duyệt</small>}
          {selected && (
            <small>
              {[selected.address, selected.customer, selected.order, selected.item]
                .filter(Boolean)
                .join(" · ")}
            </small>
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
        </div>
      </details>
      <div className="h-tabs">
        {(["GPS", "QR tĩnh", "QR động"] as const).map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={method === m}
            onClick={() => {
              via(m);
              snap(false);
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
          {scan ? "Đã quét · " + token + " · Quét lại" : "Quét mã mẫu tại điểm"}
          {method === "QR động" ? " · 60 giây" : ""}
        </button>
      )}
      <label>
        Ghi chú khi cần xác minh
        <textarea
          name="explanation"
          rows={2}
          placeholder="Bắt buộc khi mốc có bất thường hoặc gửi bù"
          maxLength={400}
        />
      </label>
      <p>
        <Smartphone size={16} /> {me.device} · Bán kính {radius} m
      </p>
    </Drawer>
  );
}
export function DayDetail() {
  const { today, staff, overlay, db, show, me } = useHr();
  const p = staff.find((p) => p.id === overlay?.employee);
  if (!p) return null;
  const d = overlay?.day ?? today,
    r = workday(db, p, d, today);
  if (me.id === p.id && !rulesOn(db, p, today).options.detail)
    return <Drawer title="Bảng công chi tiết">Đã tắt xem chi tiết cá nhân.</Drawer>;
  return (
    <Drawer title={stamp(d) + " · " + p.name}>
      <Tags p={p} shift={r.shift.id} />
      {r.warnings.map((warning) => (
        <p key={warning} className="h-warn">
          {warning}
        </p>
      ))}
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
      <OvertimeParts parts={r.otParts} />
      {!!r.otMeals && <small>Ăn ca làm thêm · {r.otMeals} suất</small>}
      <p>
        {r.shift.name} · {r.shift.start} – {scheduleOn(db, p, d).short ? r.shift.sat : r.shift.end}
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
  const { db, overlay, save, me, staff, today, show, busy } = useHr();
  const [text, setText] = useState("");
  const v = db.punches.find((p) => p.id === overlay?.id),
    p = staff.find((p) => p.id === v?.employee);
  if (!p || !v) return null;
  const review = db.reviews.find((r) => r.id === v.id);
  if (!maySeeProof(db, me.id, v, today))
    return <Drawer title="Phiếu chấm công">Bạn không có quyền xem phiếu này.</Drawer>;
  const requested = db.proofNotes?.findLast((x) => x.id === v.id)?.request;
  const allowed = canVerifyPunch(db, me.id, v, today) && !review && v.issues.length > 0;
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
      <h3>{p.name}</h3>
      <PunchReceipt v={v} />
      {((allowed && !requested) || (requested && v.employee === me.id && !review)) && (
        <div className="h-stack">
          <label>
            {allowed ? "Nội dung cần làm rõ" : "Nội dung giải trình"}
            <input maxLength={90} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <button
            type="button"
            disabled={!text.trim() || busy}
            onClick={() => save({ action: "proofNote", id: v.id, text }, "Đã ghi nội dung bổ sung.")}
          >
            {allowed ? "Yêu cầu bổ sung" : "Gửi giải trình"}
          </button>
        </div>
      )}
      {requested && !review && <small>Đang chờ nhân viên bổ sung. Mốc chưa tính công.</small>}
      {v.employee === me.id && (
        <button type="button" onClick={() => show({ type: "form", day: v.day, kind: "CAP_NHAT_CONG" })}>
          Đề nghị cập nhật công · {stamp(v.day)}
        </button>
      )}
      {allowed && (
        <>
          <label>
            Quyết định
            <select name="choice">
              <option value="yes" disabled={!!requested}>
                Công nhận
              </option>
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
