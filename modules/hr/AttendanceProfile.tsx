import { useState, type ReactNode } from "react";
import { type Employee, kinds, organs } from "./types";
import { available, range, stamp, workday, endMonth, scheduleOn } from "./logic/calendar";
import { grants } from "./logic/access";
import { deviceId } from "./logic/operations";
import { lastLink } from "./logic/handoff";
import { Grid, useHr, num, Tags } from "./ui";

export function AttendanceProfile({ p }: { p: Employee }) {
  const { db, month, today, me, show, hr } = useHr();
  const [tab, choose] = useState("Thông tin");
  const link = lastLink(db, p.id),
    code = link?.code;
  const tabs = ["Thông tin", "Lịch ca", "Bảng công", "Đơn từ", "Quỹ phép", "Thiết bị", "Lịch sử"].filter(
    (k) =>
      k === "Thông tin" ||
      k === "Lịch ca" ||
      (k === "Lịch sử" && hr && grants(db, me.id, "Nhật ký", "Xem")) ||
      (k !== "Lịch sử" && grants(db, me.id, k === "Quỹ phép" ? "Đơn từ" : k, "Xem")),
  );
  const open = tabs.includes(tab) ? tab : tabs[0];
  const names = (id?: string) => db.employees.find((e) => e.id === id)?.name ?? "Chưa xác định";
  const days = () =>
    range(month + "-01", endMonth(month))
      .filter((d) => d >= p.joined && (!p.left || d < p.left))
      .map((d) => workday(db, p, d, today));
  let view: ReactNode;
  switch (open) {
    case "Lịch ca":
    case "Bảng công": {
      const payroll = open === "Bảng công";
      view = (
        <>
          <b>Tháng {month.split("-").reverse().join("/")}</b>
          <Grid
            heads={
              payroll
                ? ["Ngày", "Ca", "Vào – Ra", "Công", "Trạng thái"]
                : ["Ngày", "Ca", "Khung giờ", "Theo lịch"]
            }
            rows={days().map((r) => [
              <button
                type="button"
                key={r.d}
                className="h-link"
                onClick={() => show({ type: "day", employee: p.id, day: r.d })}
              >
                {stamp(r.d)}
              </button>,
              r.shift.id,
              ...(payroll
                ? [(r.arrive || "—") + " – " + (r.depart || "—"), num(r.credit), r.status]
                : [
                    r.shift.start + " – " + (scheduleOn(db, p, r.d).short ? r.shift.sat : r.shift.end),
                    r.scheduled ? num(r.scheduled) + " công" : "Nghỉ",
                  ]),
            ])}
          />
        </>
      );
      break;
    }
    case "Đơn từ":
      view = (
        <Grid
          heads={["Mã đơn", "Loại đơn", "Từ ngày", "Trạng thái"]}
          rows={db.forms
            .filter((f) => f.employee === p.id && (p.id === me.id || f.status !== "Nháp"))
            .map((f) => [
              <button type="button" key={f.id} onClick={() => show({ type: "thread", id: f.id })}>
                {f.id}
              </button>,
              kinds[f.kind],
              stamp(f.from),
              f.status,
            ])}
        />
      );
      break;
    case "Quỹ phép": {
      const reasons = {
        opening: "Đầu kỳ",
        adjustment: "Điều chỉnh",
        hold: "Giữ chỗ",
        release: "Trả chỗ",
        used: "Đã dùng",
        reverse: "Hoàn lại",
      };
      view = (
        <>
          <div className="h-note">Khả dụng · {num(available(db, p, today))} ngày</div>
          <Grid
            heads={["Năm", "Ghi nhận", "Số ngày", "Mã đơn"]}
            rows={(db.ledger ?? [])
              .filter((x) => x.employee === p.id)
              .map((x) => [x.year, reasons[x.reason], num(x.delta), x.request || "—"])}
          />
        </>
      );
      break;
    }
    case "Thiết bị":
      view = (
        <>
          <b>
            {p.device} · {deviceId(db, p) || "Chưa có mã máy"}
          </b>
          <Grid
            heads={["Ngày", "Thao tác", "Người xử lý"]}
            rows={(db.deviceHistory ?? [])
              .filter((x) => x.employee === p.id)
              .map((x) => [
                stamp(x.at),
                (
                  {
                    request: "Xin đổi",
                    replace: "Duyệt đổi",
                    approve: "Đăng ký",
                    reject: "Từ chối",
                    revoke: "Thu hồi",
                  } as Record<string, string>
                )[x.action] ?? "Cập nhật",
                x.by,
              ])}
          />
        </>
      );
      break;
    case "Lịch sử":
      view = (
        <Grid
          heads={["Ngày", "Mã xác minh", "Người ghép", "Lý do"]}
          rows={(db.staffLinks ?? [])
            .filter((x) => x.employee === p.id)
            .map((x) => [stamp(x.at), x.code, names(x.by), x.note || "Xác minh mã"])}
        />
      );
      break;
    default:
      view = (
        <>
          <Tags p={p} />
          <p>Mã chấm công · {p.code}</p>
          {hr && <p>Mã hồ sơ gốc · {code ?? "Chưa ghép"}</p>}
          <p>Ngày bắt đầu · {stamp(p.joined)}</p>
          <p>Địa điểm · {p.workplace || organs[p.org]}</p>
          <p>Quản lý trực tiếp · {names(p.manager)}</p>
          <p>Công chuẩn · {p.standard ?? "Theo quy định"}</p>
          <div className="h-note">
            Phép khả dụng · {num(available(db, p, today))} ngày trên {num(p.balance)} ngày đầu kỳ
          </div>
        </>
      );
  }
  return (
    <>
      <div className="h-wrap">
        {tabs.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={open === k}
            className={open === k ? "h-main" : ""}
            onClick={() => choose(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {view}
    </>
  );
}
