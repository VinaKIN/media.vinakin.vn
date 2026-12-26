import { useState } from "react";
import { type Employee, type Kind, kinds, isLeave } from "./types";
import { Grid, Panel, field, num, Person, useHr } from "./ui";
import { annualAccount } from "./logic/ledger";
import { leaveUsage, otYear, yearMonths } from "./logic/annual";
import { endMonth, period, rulesOn, stamp, vietnam } from "./logic/schedule";
import { leaveType } from "./logic/leave";
import { durationText } from "./logic/overtime";
import { download } from "./ImportWizard3Step";
import { grants } from "./logic/access";
const tag = (v: number, max: number | null) =>
  max === null
    ? "Chưa có hạn mức"
    : (v > max ? "Vượt" : v >= max * 0.8 ? "Từ 80%" : "Bình thường") +
      " · " +
      (v > max ? "vượt " : "còn ") +
      durationText(Math.abs(max - v));
export function AnnualPanel() {
  const { today, db, me, selected, page, busy, save } = useHr(),
    y = +today.slice(0, 4);
  const [year, setYear] = useState(y),
    [kind, setKind] = useState<Kind>("NGHI_PHEP"),
    [future, setFuture] = useState(true),
    [status, setStatus] = useState(""),
    [detail, focus] = useState(""),
    [person, who] = useState("");
  const ot = page === "otYear",
    end = year + "-12-31",
    asOf = end < today ? end : today,
    months = yearMonths(year),
    annual = kind === "NGHI_PHEP",
    monthIndex = year === y ? +today.slice(5, 7) - 1 : 11;
  const closed = db.annualClosures?.find((x) => x.year === year),
    can = grants(db, me.id, "Hồ sơ", "Sửa");
  const data = selected
    .filter((p) => (!person || p.id === person) && p.joined <= end)
    .map((p) => {
      if (ot) {
        const a = otYear(db, p, year, today),
          m = a.months[monthIndex];
        return {
          p,
          remaining: a.limit === null ? null : a.limit - a.total,
          values: [a.prior, a.actual, a.total, a.pay, a.comp]
            .map(durationText)
            .concat(
              tag(m.actual + m.prior, m.limit),
              tag(a.total, a.limit),
              ...a.months.map(
                (x) =>
                  durationText(x.registered) +
                  " / " +
                  durationText(x.actual) +
                  " · " +
                  tag(x.actual + x.prior, x.limit),
              ),
            ),
        };
      }
      const now = annualAccount(db, p, asOf, year),
        full = annualAccount(db, p, end),
        remaining = now.remaining;
      const usage = leaveUsage(db, p, year, future ? end : asOf, kind);
      const rows = months.map((m) =>
        num(
          usage.days
            .filter((x) => period(x.day) === m && x.form.status === "Đã duyệt")
            .reduce((s, x) => s + x.days, 0),
        ),
      );
      if (!annual) {
        const max = leaveType(db, p, end, kind)?.yearMax;
        return {
          p,
          remaining: max ? max - usage.used - usage.held : null,
          values: [
            max ? num(max) : "—",
            num(usage.used),
            num(usage.held),
            max ? num(max - usage.used - usage.held) : "—",
            ...rows,
          ],
        };
      }
      const entries =
        db.ledger?.filter((x) => x.employee === p.id && x.year === year && x.kind === "NGHI_PHEP") ?? [];
      const later = future
        ? []
        : entries.filter((x) => x.request && db.forms.some((f) => f.id === x.request && f.from > asOf));
      const adjust = entries.filter((x) => x.reason === "adjustment").reduce((s, x) => s + x.delta, 0);
      const paid =
        now.used +
        later.filter((x) => ["used", "reverse"].includes(x.reason)).reduce((s, x) => s + x.delta, 0);
      const held =
        now.held +
        later.filter((x) => ["hold", "release"].includes(x.reason)).reduce((s, x) => s + x.delta, 0);
      const yr = full.opening + full.earned + full.carried - full.expired;
      const current = remaining + now.used + now.held;
      return {
        p,
        remaining: current - paid - held,
        values: [
          p.annual ?? rulesOn(db, p, asOf).policy.annual,
          now.opening - adjust,
          full.earned,
          full.carried,
          adjust,
          full.expired,
          yr,
          current,
          paid,
          held,
          yr - paid - held,
          current - paid - held,
        ]
          .map((n) => num(n))
          .concat(rows),
      };
    })
    .filter(
      (x) =>
        !status ||
        (x.remaining !== null &&
          (status === "negative" ? x.remaining < 0 : x.remaining >= 0 && x.remaining <= (ot ? 120 : 2))),
    );
  const headers = [
    "Mã",
    "Nhân viên",
    "Đơn vị",
    ...(ot
      ? ["Đầu kỳ", "Công nhận", "Tổng", "Hưởng lương", "Nghỉ bù", "Hạn tháng " + (monthIndex + 1), "Hạn năm"]
      : annual
        ? [
            "Tiêu chuẩn",
            "Đầu kỳ",
            "Tích lũy gồm thâm niên",
            "Chuyển sang",
            "Điều chỉnh",
            "Hết hạn",
            "Được dùng năm",
            "Đến nay",
            "Đã dùng",
            "Đang giữ",
            "Còn cả năm",
            "Còn đến nay",
          ]
        : ["Hạn năm", "Đã dùng", "Đang giữ", "Còn"]),
    ...months.map((_, i) => "T" + (i + 1)),
  ];
  const active = data.find((x) => x.p.id === detail)?.p;
  return (
    <Panel title={ot ? "Tổng hợp làm thêm" : "Theo dõi ngày nghỉ"}>
      <div className="h-pad h-wrap">
        <select aria-label="Năm tổng hợp" value={year} onChange={(e) => setYear(+e.target.value)}>
          {[...new Set([y, y - 1, db.leaveYear ?? y, ...(db.annualClosures ?? []).map((c) => c.year)])].map(
            (n) => (
              <option key={n}>{n}</option>
            ),
          )}
        </select>
        <select aria-label="Chọn nhân viên" value={person} onChange={(e) => who(e.target.value)}>
          <option value="">Tất cả nhân viên</option>
          {selected.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {!ot && (
          <>
            <select aria-label="Loại nghỉ" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
              {Object.entries(kinds)
                .filter(([k]) => isLeave(k) && k !== "BU")
                .map(([k, t]) => (
                  <option value={k} key={k}>
                    {t}
                  </option>
                ))}
            </select>
            <label>
              <input type="checkbox" checked={future} onChange={(e) => setFuture(e.target.checked)} /> Tính cả
              đơn trong tương lai
            </label>
          </>
        )}
        <select aria-label="Lọc số dư" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Tất cả mức</option>
          <option value="near">Còn tối đa {ot ? "2 giờ" : "2 ngày"}</option>
          <option value="negative">{ot ? "Vượt hạn mức" : "Âm phép"}</option>
        </select>
        {grants(db, me.id, "Đơn từ", "Xuất") && (
          <button
            disabled={busy || !data.length}
            onClick={async () => {
              if (
                await save(
                  {
                    action: "exportReport",
                    label: (ot ? "Làm thêm " : "Quỹ nghỉ ") + year,
                    people: data.map((x) => x.p.id),
                  },
                  "Đã ghi nhật ký xuất.",
                  true,
                )
              )
                download((ot ? "Lam-them-" : "Ngay-nghi-") + year, [
                  headers,
                  ...data.map((x) => [x.p.id, x.p.name, x.p.unit ?? x.p.org, ...x.values]),
                ]);
            }}
          >
            Xuất Excel
          </button>
        )}
      </div>
      <p className="h-pad">
        {ot
          ? "Từng tháng hiển thị giờ theo đơn / được công nhận. Giờ cũ chỉ cộng vào hạn mức tháng và năm, không tạo công hoặc nghỉ bù."
          : "Tích lũy theo quy định có hiệu lực. Bấm vào số để xem phát sinh. Các tháng hiển thị số ngày đã duyệt."}
      </p>
      {can && (ot || (annual && !closed)) && (
        <details className="h-pad">
          <summary>{ot ? "Nhập giờ cũ theo tháng" : "Điều chỉnh phép có lý do"}</summary>
          <form
            className="h-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                d = new FormData(form),
                employee = field(d, "employee"),
                note = field(d, "note"),
                n = +field(d, "amount");
              void save(
                ot
                  ? {
                      action: "openingOT",
                      employee,
                      month: field(d, "month"),
                      minutes: Math.round(n * 60),
                      note,
                    }
                  : { action: "leaveCredit", employee, year, delta: n, note },
                "Đã ghi phát sinh.",
              ).then((ok) => {
                if (ok) form.reset();
              });
            }}
          >
            <label>
              Nhân viên
              <select required name="employee">
                <option value="">Chọn người</option>
                {data.map(({ p }) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {p.name}
                  </option>
                ))}
              </select>
            </label>
            {ot && (
              <label>
                Tháng
                <select name="month" required>
                  {months
                    .filter((m) => m < period(today))
                    .map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                </select>
              </label>
            )}
            <label>
              {ot ? "Số giờ" : "Số ngày cộng hoặc trừ"}
              <input name="amount" type="number" step="any" required />
            </label>
            <label>
              Lý do
              <input name="note" required />
            </label>
            <button disabled={busy}>Ghi sổ</button>
          </form>
        </details>
      )}
      {!ot && closed && (
        <p className="h-pad">
          Đã chốt năm {year} · {stamp(vietnam(closed.at).slice(0, 10))} · {closed.by}
        </p>
      )}
      {!ot && can && annual && year < y && !closed && year >= (db.leaveYear ?? y) && (
        <details className="h-pad">
          <summary>Chốt toàn bộ năm {year}</summary>
          <p>
            Kiểm tra đủ các đơn. Chuyển phép một lần theo quy định đã bật của từng người, không phụ thuộc bộ
            lọc.
          </p>
          <button disabled={busy} onClick={() => save({ action: "closeLeave", year }, "Đã chốt năm phép.")}>
            Xác nhận chốt năm {year}
          </button>
        </details>
      )}
      {active && (
        <div className="h-pad">
          <button onClick={() => focus("")}>Đóng chi tiết</button>
          <YearDetail p={active} year={year} ot={ot} kind={kind} />
        </div>
      )}
      <Grid
        heads={headers}
        rows={data.map(({ p, values }) => [
          p.id,
          <Person p={p} key={p.id} />,
          p.unit ?? p.org,
          ...values.map((s, i) => (
            <button key={i} className="h-link" onClick={() => focus(p.id)}>
              {s}
            </button>
          )),
        ])}
      />
    </Panel>
  );
}
function YearDetail({ p, year, ot, kind }: { p: Employee; year: number; ot: boolean; kind: Kind }) {
  const { db, show, today } = useHr();
  const open = (id: string) => <button onClick={() => show({ type: "thread", id })}>{id}</button>;
  return (
    <>
      <h3>
        {p.name} · {year}
      </h3>
      {ot ? (
        otYear(db, p, year, today).months.map((x) => (
          <details key={x.month}>
            <summary>
              {x.month} · {durationText(x.actual)} · Đầu kỳ {durationText(x.prior)}
            </summary>
            {x.required.map((r, i) => (
              <p key={i}>
                {stamp(r.day)} · {open(r.request)} · {durationText(r.minutes)}
              </p>
            ))}
            {x.rows.map((r, i) => (
              <p key={i}>
                <button onClick={() => show({ type: "day", employee: p.id, day: r.day })}>
                  {stamp(r.day)}
                </button>{" "}
                · {r.band} · {durationText(r.minutes)} · Hệ số {r.factor ?? "Chưa đặt"}
              </p>
            ))}
          </details>
        ))
      ) : kind === "NGHI_PHEP" ? (
        <>
          <Grid
            heads={["Ngày ghi", "Nghiệp vụ", "Số ngày", "Lý do", "Đơn", "Người ghi"]}
            rows={(db.ledger ?? [])
              .filter((e) => e.employee === p.id && e.year === year)
              .map((e) => [
                stamp(vietnam(e.at).slice(0, 10)),
                {
                  opening: "Đầu kỳ",
                  adjustment: "Điều chỉnh",
                  hold: "Giữ chỗ",
                  release: "Hoàn giữ",
                  used: "Sử dụng",
                  reverse: "Hoàn phép",
                }[e.reason],
                num(e.delta),
                e.note ?? "—",
                e.request ? open(e.request) : "—",
                e.by ?? "Hệ thống",
              ])}
          />
          {annualAccount(db, p, endMonth(year + "-12")).events.map((x) => (
            <p key={x.day}>
              {stamp(x.day)} · Tích lũy +{num(x.amount)} ngày
            </p>
          ))}
        </>
      ) : (
        leaveUsage(db, p, year, year + "-12-31", kind).days.map((x) => (
          <p key={x.day + x.form.id}>
            {stamp(x.day)} · {num(x.days)} · {open(x.form.id)}
          </p>
        ))
      )}
    </>
  );
}
