import { BoardLayout } from "../../../shared/ui/BoardLayout";
import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, RefreshCw } from "lucide-react";
import { closed, money, summary, type Desk } from "./ledger";
import { steps, type Cycle } from "./model";
import { standardDays } from "./excel";
import { calculationCurrent } from "./book";
import { late, vnDay, sameScopeBudget } from "../logic/overview";

type Props = {
  ctx: Desk;
  selected: string;
  select: (id: string) => void;
  period: (id: string, metric?: number) => void;
  report: (id: string, index: number) => void;
  refresh: () => void;
};
const desc = [
  "Nhân sự kiểm tra công",
  "Kế toán kiểm tra đầu vào và tính lương",
  "Kế toán kiểm tra bảng và trình duyệt",
  "Giám đốc xem và duyệt từng bảng",
  "Kế toán kiểm tra trước khi khóa",
  "Theo dõi phát hành và chi trả",
];
export function Overview({
  ctx,
  selected,
  select,
  period,
  report,
  refresh,
}: Props) {
  const { book, role } = ctx;
  const [visible, show] = useState(false),
    [today, setToday] = useState(() => vnDay(new Date()));
  useEffect(() => {
    const hide = () => {
      if (document.hidden) show(false);
    };
    document.addEventListener("visibilitychange", hide);
    const timer = setInterval(() => setToday(vnDay(new Date())), 60000);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      clearInterval(timer);
    };
  }, []);
  if (role === "employee") return <p>Chỉ xem được phiếu cá nhân.</p>;
  const hr = role === "hr";
  const locked = book.periods.filter((c) => c.status === 5 && !c.deleted);
  const replaced = new Set(locked.map((c) => c.adjusts));
  const periods = book.periods
    .filter((c) => !c.deleted && !replaced.has(c.id))
    .sort((a, b) => b.month.localeCompare(a.month) || b.seq - a.seq);
  const ready = periods.filter((c) => c.status === 3);
  const c =
    periods.find((x) => x.id === selected) ??
    (role === "director" ? ready[0] : undefined) ??
    periods[0];
  if (!c)
    return (
      <p>Chưa có kỳ lương. Kế toán có thể tạo kỳ mới trong mục Kỳ lương.</p>
    );
  const standard =
    c.layout && c.layout.format % 2 === 0
      ? c.layout.days
      : standardDays(book, c);
  const low = c.inputs.filter((x) => x.days < standard);
  const high = c.inputs.filter((x) => x.days > standard);
  const zero = c.inputs.filter((x) => x.days === 0).length;
  const absent = c.staff.filter(
    (x) => !c.inputs.some((r) => r.id === x.id),
  ).length;
  const published = (p: Cycle) =>
    p.slips.filter((s) => !s.obsolete && s.state !== "Hẹn giờ");
  const due = (p: Cycle) => published(p).filter((s) => late(s, today)).length;
  const requests = (p: Cycle) =>
    published(p).filter((s) => s.state === "Khiếu nại").length;
  const review = periods.filter(
    (x) => x.status === 5 && (due(x) || requests(x)),
  );
  const ref = hr
    ? undefined
    : closed(book)
        .filter(
          (x) =>
            x.month <= c.month &&
            x.unit === c.unit &&
            x.kind === c.kind &&
            x.job === c.job &&
            x.contract === c.contract &&
            x.seq === c.seq &&
            x.rows.length &&
            x.rows.length === x.staff.length &&
            !x.rows.some((r) => r.issue),
        )
        .sort((a, b) => b.month.localeCompare(a.month))[0];
  const sum = ref && summary(ref.rows),
    plan = ref && sameScopeBudget(ref, "VinaKIN", "");
  const txt = (value: number) => (visible ? money(value) + " đ" : "••••••");
  const check =
    !hr &&
    c.status >= 2 &&
    c.status < 5 &&
    !calculationCurrent(c, book, ctx.catalog);
  const failures = c.rows.filter((x) => x.issue).length;
  const details = (title: string, info: string, run?: () => void) => (
    <div className="vpay-row vpay-line" key={title}>
      <div>
        <b>{title}</b>
        <small>{info}</small>
      </div>
      {run && (
        <button onClick={run} aria-label={"Xem " + title}>
          <ArrowRight />
        </button>
      )}
    </div>
  );
  const tile = (
    title: string,
    value: string,
    caption: string,
    run: () => void,
  ) => (
    <button onClick={run}>
      <span>{title}</span>
      <strong>{value}</strong>
      <small>{caption}</small>
    </button>
  );
  const reportCard = (title: string, value: number, index: number) =>
    ref && tile(title, txt(value), ref.name, () => report(ref.id, index));
  return (
    <div className="vpay">
      <div className="vpay-row vpay-tools">
        <select
          aria-label="Kỳ theo dõi"
          value={c.id}
          onChange={(e) => select(e.target.value)}
        >
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {steps[p.status]}
            </option>
          ))}
        </select>
        <div className="vpay-actions">
          {!hr && (
            <button onClick={() => show(!visible)}>
              {visible ? <EyeOff /> : <Eye />}
              {visible ? "Ẩn số tiền" : "Hiện số tiền"}
            </button>
          )}
          <button
            disabled={ctx.busy}
            onClick={() => {
              show(false);
              refresh();
            }}
          >
            <RefreshCw /> Tải lại
          </button>
        </div>
      </div>
      <div className="vpay-cards">
        {tile("Hồ sơ trong kỳ", String(c.staff.length), c.unit, () =>
          period(c.id),
        )}
        {tile("Dưới công chuẩn", String(low.length), "Cần kiểm tra lý do", () =>
          period(c.id, 1),
        )}
        {hr ? (
          <>
            {tile(
              "Đúng công chuẩn",
              String(c.inputs.filter((x) => x.days === standard).length),
              standard + " công chuẩn",
              () => period(c.id, 2),
            )}
            {tile("Chưa có công", String(zero), "Trong số dưới chuẩn", () =>
              period(c.id, 3),
            )}
          </>
        ) : (
          <>
            {tile(
              "Chờ giám đốc duyệt",
              String(ready.length),
              "Tất cả các kỳ",
              () =>
                ready.length
                  ? period(ready[0].id)
                  : ctx.notice("Không có kỳ nào đang chờ phê duyệt."),
            )}
            {tile(
              "Quá hạn xác nhận",
              String(review.reduce((a, x) => a + due(x), 0)),
              "Các kỳ đã khóa",
              () => {
                const p = review.find((p) => due(p));
                if (p) period(p.id, 4);
                else ctx.notice("Không có phiếu quá hạn xác nhận.");
              },
            )}
          </>
        )}
      </div>
      <BoardLayout board="payroll.overview" user={role} admin={role==="director"} title="Điều hành kỳ lương"
        template={{board:"payroll.employee",title:"Mẫu biểu đồ nhân viên", cards:[{id:"income",title:"Thu nhập theo kỳ"},{id:"annual",title:"Lũy kế năm"}]}}
        cards={[{id:"pending",title:hr?"Kiểm tra trước khi chốt":"Việc cần xử lý",content:(
        <section className="vpay-box">
          <h2>{hr ? "Kiểm tra trước khi chốt" : "Việc cần xử lý"}</h2>
          <div className="vpay-warn">
            <strong>
              {steps[c.status]} · {c.name}
            </strong>
            <p>
              {hr
                ? c.status === 0
                  ? "Đối chiếu ngày làm, phép và bảng công trước khi chốt."
                  : "Đã chốt công. Liên hệ kế toán nếu cần kiểm tra lại."
                : desc[c.status]}
            </p>
            <button onClick={() => period(c.id)}>
              Mở chi tiết kỳ <ArrowRight />
            </button>
          </div>
          {low.length > 0 &&
            details(
              "Đối chiếu ngày công",
              low.length +
                " hồ sơ dưới chuẩn" +
                (zero ? ", gồm " + zero + " hồ sơ chưa có công" : "") +
                ". Kiểm tra phép và lịch làm việc trước khi kết luận.",
              () => period(c.id, 1),
            )}
          {high.length > 0 &&
            details(
              "Trên công chuẩn",
              high.length + " hồ sơ vượt chuẩn. Kiểm tra ca và giờ làm thêm.",
              () => period(c.id),
            )}
          {check &&
            details(
              "Dữ liệu đã thay đổi",
              "Cần đối chiếu phiên bản chính sách hoặc mẫu trước khi tiếp tục.",
              () => period(c.id),
            )}
          {!hr &&
            failures > 0 &&
            details("Dòng tính cần sửa", failures + " dòng có lỗi", () =>
              period(c.id, 2),
            )}
          {!hr &&
            ready.map((x) =>
              details(
                "Chờ duyệt · " + x.name + " · Kỳ " + x.seq,
                "Kiểm tra từng hồ sơ và lý do chênh lệch.",
                () => period(x.id),
              ),
            )}
          {!hr &&
            review.map((x) =>
              details(
                "Phản hồi · " + x.name + " · Kỳ " + x.seq,
                due(x) +
                  " quá hạn xác nhận · " +
                  requests(x) +
                  " khiếu nại đang chờ",
                () => period(x.id, 5),
              ),
            )}
          {hr &&
            low.map((x) =>
              details(
                c.staff.find((e) => e.id === x.id)?.name + " · " + x.id,
                x.days + " / " + standard + " công",
                () => period(c.id, 1),
              ),
            )}
        </section>
        )},{id:"sources",title:"Nguồn dữ liệu trong kỳ",content:(
        <section className="vpay-box">
          <h2>Nguồn dữ liệu trong kỳ</h2>
          <small>
            {c.name} · Phiên bản sổ {book.revision}
          </small>
          {details(
            "Hồ sơ và ngày công",
            absent
              ? absent + " hồ sơ thiếu dòng đầu vào"
              : c.inputs.length +
                  " dòng · " +
                  (c.status === 0 ? "Chưa chốt công" : "Đã chốt công"),
            () => period(c.id),
          )}
          {hr ? (
            <p>
              Nhân sự chỉ kiểm tra công và hồ sơ thuộc kỳ. Số tiền do kế toán
              đối chiếu.
            </p>
          ) : (
            <>
              {details(
                "KPI và hiệu suất",
                c.inputs.filter((i) => i.kpi !== 0).length +
                  " dòng khác 0 · Chưa xác minh với Workflow",
              )}
              {details(
                "Doanh số và hoa hồng",
                c.inputs.filter((i) => i.sales || i.commission).length +
                  " dòng khác 0 · Chưa đối chiếu chứng từ CRM",
              )}
              {details(
                "Tạm ứng và khấu trừ",
                c.inputs.filter((i) => i.advance || i.deduction).length +
                  " dòng khác 0 · Kiểm tra số thực thu hồi",
              )}
              {details(
                "Chính sách",
                c.policy
                  ? "Đang dùng bản hiệu lực từ " + c.policy.from
                  : "Chưa lưu bản tính cho kỳ này",
              )}
              <small>
                Các số trên lấy từ sổ thử. Giá trị 0 không chứng minh nguồn đã
                đồng bộ.
              </small>
            </>
          )}
        </section>
        )}]} />
      {!hr &&
        (ref && sum ? (
          <>
            <div className="vpay-row">
              <div>
                <h2>Đối chiếu kỳ đã khóa</h2>
                <small>
                  {ref.name} · {ref.unit} ·{" "}
                  {ref.id === c.id
                    ? "Kỳ đang xem"
                    : "Kỳ tham chiếu gần nhất cùng phạm vi"}
                </small>
              </div>
            </div>
            <div className="vpay-cards">
              {reportCard("Chi phí công ty", sum.cost, 3)}
              {reportCard("Thực nhận", sum.net, 0)}
              {reportCard("Thuế TNCN", sum.tax, 1)}
              {reportCard("Bảo hiểm cá nhân", sum.insurance, 1)}
            </div>
          <BoardLayout board="payroll.locked" user={role} admin={role==="director"} title="Đối chiếu kỳ đã khóa"
            cards={[{id:"budget",title:"Thực hiện ngân sách",content:(
              <section className="vpay-box">
                <h2>Thực hiện ngân sách</h2>
                {plan === undefined ? (
                  <p>Chưa cấu hình ngân sách cùng phạm vi.</p>
                ) : (
                  <>
                    {" "}
                    {details("Kế hoạch", txt(plan))}
                    {details("Thực hiện", txt(sum.cost))}
                    {details(
                      sum.cost <= plan ? "Còn lại" : "Vượt ngân sách",
                      txt(Math.abs(plan - sum.cost)),
                      () => report(ref.id, 7),
                    )}
                    {visible && (
                      <>
                        <progress
                          value={Math.min(plan, sum.cost)}
                          max={plan}
                          aria-label="Sử dụng ngân sách"
                        />{" "}
                        {((sum.cost / plan) * 100).toLocaleString("vi-VN", {
                          maximumFractionDigits: 1,
                        })}
                        %
                      </>
                    )}
                  </>
                )}
              </section>
            )},{id:"release",title:"Phát hành và chi trả",content:(
              <section className="vpay-box">
                <h2>Phát hành và chi trả</h2>
                {details(
                  "Phiếu đã phát hành",
                  published(ref).length +
                    " / " +
                    ref.staff.length +
                    " · " +
                    published(ref).filter((s) => s.state === "Đã xác nhận")
                      .length +
                    " đã xác nhận",
                  () => period(ref.id),
                )}
                {details(
                  "Chi trả",
                  ref.adjusts
                    ? "Đối chiếu riêng kỳ điều chỉnh"
                    : ref.paid
                      ? "Đã chi mẫu"
                      : "Chưa ghi nhận chi mẫu",
                  () => report(ref.id, 4),
                )}
                {details(
                  "MISA",
                  ref.handed
                    ? "Đã lập gói mẫu, chưa xác nhận hạch toán"
                    : "Chưa lập gói đối chiếu",
                )}
              </section>
            )}]} />
          </>
        ) : (
          <p className="vpay-box">
            Chưa có kỳ đã khóa cùng phạm vi đủ điều kiện báo cáo.
          </p>
        ))}
    </div>
  );
}
