import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  type Goal,
  type Period,
  periods,
  range,
  iso,
  today,
  date,
} from "./logic/model";
import { Modal, Icon } from "./ui";

type Dates = Pick<Goal, "period" | "start" | "end">;
export function PeriodPicker({
  value,
  choose,
  close,
}: {
  value: Dates;
  choose: (v: Dates) => void;
  close: () => void;
}) {
  const now = today(),
    base = value.start || now;
  const [v, set] = useState(value),
    [cursor, move] = useState(
      +base.slice(0, 4) * 12 + Number(base.slice(5, 7)) - 1,
    );
  const { period: p, start: a, end: b } = v,
    y = Math.floor(cursor / 12),
    m = cursor % 12,
    d = y - (y % 10);
  const step = p === "Năm" ? 120 : p === "Tháng" || p === "Quý" ? 24 : 1;
  const month = (c: number) =>
    "Tháng " + ((c % 12) + 1) + " / " + Math.floor(c / 12);
  function option(r: Dates, label: string) {
    return (
      <button
        key={r.start}
        className={r.start === a && r.end === b ? "on" : ""}
        onClick={() => set(r)}
      >
        {label}
      </button>
    );
  }
  function calendar(c: number) {
    const yy = Math.floor(c / 12),
      mm = c % 12,
      pad = (new Date(Date.UTC(yy, mm, 1)).getUTCDay() + 6) % 7;
    return (
      <section key={c}>
        <h4>{month(c)}</h4>
        <div className="gdays">
          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((s) => (
            <small key={s}>{s}</small>
          ))}
          <span
            style={{
              display: pad ? "block" : "none",
              gridColumn: "span " + (pad || 1),
            }}
          />
          {Array.from({ length: +iso(yy, mm + 1, 0).slice(-2) }, (_, i) => {
            const day = iso(yy, mm, i + 1);
            return (
              <button
                key={day}
                title={date(day)}
                className={
                  day === a || day === b
                    ? "on"
                    : day > a && day < b
                      ? "in"
                      : day === now
                        ? "today"
                        : ""
                }
                onClick={() =>
                  set(
                    !a || b
                      ? { period: p, start: day, end: "" }
                      : {
                          period: p,
                          start: a < day ? a : day,
                          end: a > day ? a : day,
                        },
                  )
                }
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </section>
    );
  }
  const tab = (period: Period) =>
    set(value.period === period ? value : { period, start: "", end: "" });
  return (
    <Modal
      title="Kỳ thực hiện"
      width={770}
      close={close}
      footer={
        <>
          <span className="gpush">
            {a && date(a)}
            {b && " – " + date(b)}
          </span>
          <button onClick={close}>Hủy</button>
          <button
            className="primary"
            disabled={!a || !b}
            onClick={() => {
              choose(v);
              close();
            }}
          >
            Đồng ý
          </button>
        </>
      }
    >
      <div className="gperiod">
        <div>
          {periods.map((t) => (
            <button
              key={t}
              className={p === t ? "on" : ""}
              onClick={() => tab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div>
          <div className="gline">
            <Icon
              label="Trước"
              disabled={y <= 1010}
              onClick={() => move(cursor - step)}
            >
              <ChevronLeft />
            </Icon>
            <b>
              {p === "Năm"
                ? "Năm " + d + " - Năm " + (d + 9)
                : p === "Tuần"
                  ? month(cursor)
                  : p === "Tùy chọn"
                    ? "Chọn ngày bắt đầu và kết thúc"
                    : "Năm " + y + " – " + (y + 1)}
            </b>
            <Icon
              label="Sau"
              disabled={y >= 9980}
              onClick={() => move(cursor + step)}
            >
              <ChevronRight />
            </Icon>
          </div>
          {p === "Tuần" ? (
            <div className="gweeks">
              {Array.from(
                { length: Math.ceil(+iso(y, m + 1, 0).slice(-2) / 7) },
                (_, i) => {
                  const r = range(p, y, m, i + 1);
                  return option(
                    r,
                    "Tuần " +
                      (i + 1) +
                      " (" +
                      date(r.start).slice(0, 5) +
                      " - " +
                      date(r.end) +
                      ")",
                  );
                },
              )}
            </div>
          ) : p === "Năm" ? (
            <div className="gpairs">
              {Array.from({ length: 10 }, (_, i) =>
                option(range(p, d + i), "Năm " + (d + i)),
              )}
            </div>
          ) : p === "Tùy chọn" ? (
            <>
              <div className="gpairs">
                {calendar(cursor)}
                {calendar(cursor + 1)}
              </div>
              <button
                className="text"
                onClick={() => {
                  move(+now.slice(0, 4) * 12 + Number(now.slice(5, 7)) - 1);
                  set({ period: p, start: now, end: now });
                }}
              >
                Hôm nay
              </button>
            </>
          ) : (
            <div className="gpairs">
              {[y, y + 1].map((yy) => (
                <section key={yy}>
                  <h4>Năm {yy}</h4>
                  <div className="gpairs">
                    {Array.from({ length: p === "Quý" ? 4 : 12 }, (_, i) =>
                      option(
                        range(p, yy, i * (p === "Quý" ? 3 : 1)),
                        p + " " + (i + 1),
                      ),
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
