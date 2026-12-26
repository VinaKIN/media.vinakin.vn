import { CalendarDays, ChevronRight, ClipboardList, Clock3, UserCheck } from "lucide-react";
import { attendance } from "./logic/calendar";
import { grants } from "./logic/access";
import { useHr } from "./ui";
import { DayLedger } from "./DayLedger";
import { TaskMascot } from "@/components/crm/TaskMascot";
import { filterDay } from "./TimesheetSummaryTable";

function Skyline() {
  return (
    <svg className="cc-tower" viewBox="0 0 280 183" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <g fill="none" stroke="#edcc91" strokeWidth=".65">
        <circle cx="176" cy="96" r="69" opacity=".32" />
        <circle cx="176" cy="96" r="61" opacity=".19" />
        <circle cx="212" cy="53" r="19" fill="#edcc91" fillOpacity=".14" opacity=".76" />
        <g strokeOpacity=".5">
          <path
            d="M44 163h234M11 171h268M120 34h106M42 132h112M157 13v165M247 62v116M72 105v73"
            strokeDasharray="3 3"
          />
          <path d="M24 159h29v-31h21v31m-15-29v29m7-29v29M225 159v-53h37v53m-33-51v51m6-51v51m6-51v51m6-51v51m6-51v51m5-51v51" />
        </g>
        <g fill="#17354d" strokeWidth="1.05">
          <path d="M93 159V68l64-38 50 28v101Z" />
          <path d="M157 30v129h50V58Z" fill="#24455a" />
          <path
            d="M157 42 99 75v84m58-117 44 22v95M93 88l64-31 50 20M93 108l64-23 50 12M93 128l64-13 50 7M93 145l64-4 50 2"
            fill="none"
          />
        </g>
        <g strokeOpacity=".82">
          <path d="M105 72v87m7-91v91m8-96v96m9-101v101m9-106v106m9-111v111m17-113v113m8-109v109m7-105v105m7-102v102m7-98v98" />
          <path d="M93 81l64-31 50 21M93 103l64-24 50 13M93 124l64-14 50 8M93 142l64-5 50 2" />
        </g>
        <path
          d="M56 160v-30l62-14 23 7v37Zm0-23 62-14 23 6m-23-13v44m-53-24v24m13-28v28m14-32v32m14-35v35m22-33v33"
          fill="#18364c"
          strokeWidth="1"
        />
        <path
          d="M181 160v-29l43-17 35 13v33Zm0-22 43-17 35 12m-35-19v46m-34-25v25m10-29v29m11-34v34m22-36v36m10-32v32m9-29v29"
          fill="#19384e"
          strokeWidth="1"
        />
        <path d="M35 160h245M74 164h155m-88 5h111M150 160l-9 11m31-11 13 11" />
        <path d="m60 89 5 2 5-5m-24 16 4 1 4-4m37-57 4 2 5-5" />
      </g>
    </svg>
  );
}

export function ShiftOverview({ holiday }: { holiday: string }) {
  const { db, rows, me, go, filter, filterBy, forms, role, from, to, portable } = useHr();
  const stats = attendance(rows);
  const pending = forms.filter((f) => f.status === "Chờ duyệt").length;
  const late = rows.filter((r) => filterDay(r, "Đi muộn")).length;
  const canSee = (name: string, area: string) =>
    !db.system?.hidden.includes(name) && grants(db, me.id, area, "Xem");
  const open = (status: string) => {
    filterBy({ status });
    if (window.matchMedia("(max-width: 767px)").matches) {
      requestAnimationFrame(() =>
        document.querySelector(".cc-watchlist")?.scrollIntoView({ block: "start" }),
      );
    }
  };
  const items = [
    ["", from === to ? "Nhân sự" : "Lượt", rows.length],
    ["Chưa có mốc", "Chưa vào", stats.absent.length],
    ["Nghỉ cả ca", "Nghỉ cả ca", stats.leave.length],
  ] as const;
  const calendar = holiday && (role === "hr" || role === "director") && grants(db, me.id, "Quy định", "Xem");
  return (
    <>
      <div className="cc-overview">
        <section className="cc-hero vk-intro vk-intro-clock" aria-label="Tình hình chấm công">
          <Skyline />
          <TaskMascot action="clock" portable={portable} />
          <button className="cc-rate" onClick={() => open("Có mốc vào")}>
            <span className="cc-caption">Tỷ lệ vào ca</span>
            <strong>
              {stats.percent === null ? "—" : stats.percent}
              {stats.total > 0 && <span>%</span>}
            </strong>
            <span>
              {stats.total
                ? stats.count + " trong " + stats.total + (from === to ? " người" : " lượt") + " đã vào ca"
                : "Không có ca cần chấm"}
            </span>
          </button>
          <div className="cc-totals">
            {items.map(([status, label, value]) => (
              <button key={label} onClick={() => open(status)}>
                <b>{value}</b>
                {label}
              </button>
            ))}
          </div>
        </section>
        <section className="cc-card cc-tasks">
          <h3>Cần xử lý</h3>
          {canSee("requests", "Đơn từ") && (
            <button onClick={() => go("requests", { ...filter, status: "Chờ duyệt" })}>
              <ClipboardList />
              <span>
                {pending} đơn chờ duyệt<small>Trong phạm vi bạn được xem</small>
              </span>
              <ChevronRight />
            </button>
          )}
          <button onClick={() => open("Đi muộn")}>
            <Clock3 />
            <span>
              {late} trường hợp đi muộn<small>Lọc danh sách bên dưới</small>
            </span>
            <ChevronRight />
          </button>
          {calendar ? (
            <button onClick={() => go("settings", { status: "leave" })}>
              <CalendarDays />
              <span>
                Kiểm tra lịch lễ<small>Chưa xác nhận đủ cho năm {from.slice(0, 4)}</small>
              </span>
              <ChevronRight />
            </button>
          ) : (
            <button onClick={() => open("Chưa có mốc")}>
              <UserCheck />
              <span>
                {stats.absent.length} chưa có mốc vào hợp lệ
                <small>{stats.waiting.length} mốc vào chờ xác minh</small>
              </span>
              <ChevronRight />
            </button>
          )}
        </section>
      </div>
      <DayLedger data={rows.filter((r) => filterDay(r, filter.status))} />
    </>
  );
}
