import { SheetDrop } from "../../../shared/ui/SheetDrop";
import { useState } from "react";
import {
  FileDown,
  FileUp,
  Plus,
  RefreshCw,
  ChevronRight,
  Eye,
  EyeOff,
  CalendarDays,
  Users,
  Wallet,
  ClipboardCheck,
  AlertCircle,
} from "lucide-react";
import { type Desk, money, sheet, summary } from "./ledger";
import { PayGrid } from "./PayGrid";
import {
  type Role,
  type Book,
  type Cycle,
  type Input,
  type Action,
  actors,
  steps,
  operations,
} from "./model";
import { formatMonth, dateVN, calculationCurrent } from "./book";
import { late, vnDay } from "../logic/overview";
import { Ask, Create, Release, InputForm, Form } from "./Forms";
import { Compare } from "./Compare";
import { SlipView } from "./Slips";
import { fold } from "../logic/catalog";
import { download } from "../../teamspace/Forms";

type Props = {
  ctx: Desk;
  startMetric?: number;
  initialPeriod?: string;
  selected: string;
  select: (id: string) => void;
  switchRole?: (r: Role) => void;
  approve: (c: Cycle) => void;
  refresh: () => void;
};
const next = [
  "Kiểm tra số ngày làm việc và chốt công.",
  "Đối chiếu nguồn, sau đó tính lương.",
  "Kiểm tra từng khoản trước khi trình.",
  "Kiểm tra kết quả để duyệt hoặc trả lại.",
  "Khóa kỳ để giữ nguyên kết quả và phát hành phiếu.",
  "Theo dõi phiếu và giải quyết thắc mắc.",
];
const who: Role[] = [
  "hr",
  "finance",
  "finance",
  "director",
  "finance",
  "finance",
];
export function Period(props: Props) {
  const { ctx, select, selected, refresh } = props,
    b = ctx.book,
    periods = b.periods.filter((c) => !c.deleted);
  const c = periods.find((x) => x.id === selected) ?? periods[0];
  const [add, make] = useState(false);
  return (
    <>
      <div className="rk-tools rk-top">
        {c && (
          <label>
            <CalendarDays />
            <select
              aria-label="Chọn kỳ"
              value={c.id}
              onChange={(e) => select(e.target.value)}
            >
              {periods.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {steps[x.status]}
                </option>
              ))}
            </select>
          </label>
        )}
        <button onClick={refresh} disabled={ctx.busy}>
          <RefreshCw />
          Tải lại
        </button>
        {ctx.role === "finance" && (
          <button onClick={() => make(true)}>
            <Plus />
            Tạo kỳ
          </button>
        )}
      </div>
      {add && (
        <Create
          ctx={ctx}
          close={() => make(false)}
          created={(b) => select(b.periods[0].id)}
        />
      )}
      {c ? (
        <Board
          {...props}
          key={c.id + ":" + props.startMetric}
          startMetric={props.initialPeriod === c.id ? props.startMetric : 0}
          c={c}
        />
      ) : (
        <p>Chưa có kỳ. Kế toán có thể tạo kỳ hoặc khôi phục trong Nhật ký.</p>
      )}
    </>
  );
}
function Board({
  ctx,
  c,
  switchRole,
  approve,
  select,
  startMetric,
}: Props & { c: Cycle }) {
  const { role, book: b, send } = ctx,
    hr = role === "hr",
    finance = role === "finance",
    period = c.id,
    stage = c.status,
    isLocked = stage === 5,
    obsolete = b.periods.some(
      (x) => x.status === 5 && x.adjusts === c.id && !x.deleted,
    );
  const [form, set] = useState(""),
    [person, choose] = useState(""),
    [line, edit] = useState<Input>(),
    [q, search] = useState(""),
    [unit, filter] = useState(""),
    [metric, focus] = useState(startMetric ?? 0),
    [show, reveal] = useState(true),
    [page, go] = useState(0),
    [sort, order] = useState(0),
    [tab, view] = useState(
      stage === 5
        ? "Phiếu lương"
        : stage >= 2
          ? "Bảng lương"
          : "Dữ liệu đầu vào",
    );
  const active = stage < 2 || hr ? "Dữ liệu đầu vào" : tab;
  const layout =
      (stage >= 2 ? c.layout : undefined) ??
      b.templates.find((t) => t.id === c.template),
    standard = layout && layout.format % 2 === 0 ? layout.days : c.standard;
  const rows = c.rows,
    sum = summary(rows),
    issues = rows.filter((r) => r.issue),
    pending = c.slips.filter((s) => s.state !== "Đã xác nhận");
  const count = c.inputs.filter((x) => x.days < standard).length,
    need = who[stage],
    missing = c.staff.length - c.slips.length;
  const close = () => set("");
  const reason = form === "return" || form === "reopen" || form === "answer";
  const target = rows.find((x) => x.employee.id === person),
    canEdit = hr ? stage === 0 : finance && show && stage <= 2;
  const slip = c.slips.find((s) => s.person === person);
  const data = active === "Dữ liệu đầu vào",
    isSlip = active === "Phiếu lương";
  const today = vnDay(new Date());
  const list = c.staff
    .filter((e, i) => {
      const x = c.inputs[i],
        r = rows[i],
        s = c.slips.find((s) => s.person === e.id);
      return (
        (!unit || e.unit === unit) &&
        fold(e.name + " " + e.id + " " + e.job).includes(fold(q)) &&
        (metric === 0 ||
          (metric === 4 || metric === 5
            ? !!s &&
              (late(s, today) ||
                (metric === 5 && !s.obsolete && s.state === "Khiếu nại"))
            : metric === 1
              ? x.days < standard
              : metric === 2
                ? hr
                  ? x.days === standard
                  : stage < 2
                    ? x.advance > 0
                    : !!r?.issue
                : hr
                  ? x.days === 0
                  : stage === 5
                    ? s?.state !== "Đã xác nhận"
                    : stage >= 2 || x.days > 0))
      );
    })
    .sort((a, b) => (sort ? sort * a.name.localeCompare(b.name, "vi") : 0));
  const status = async (
    op:
      | "seal"
      | "calculate"
      | "submit"
      | "lock"
      | "dispatch"
      | "handoff"
      | "pay"
      | "bin",
  ) => {
    const saved = await send({ op, period });
    if (!saved) return;
    if (op === "calculate") {
      focus(0);
      view("Bảng lương");
    }
    if (op === "lock") view("Phiếu lương");
    if (op === "handoff" || op === "pay") {
      const groups =
        c.policy?.transfer === "Tách theo đơn vị"
          ? [...new Set(rows.map((r) => r.employee.unit))]
          : ["VinaKIN"];
      const lines = groups.flatMap((u) =>
        rows
          .filter((r) => u === "VinaKIN" || u === r.employee.unit)
          .map((r) => [
            u,
            r.employee.id,
            r.employee.name,
            c.month,
            String(r.net),
            "Mẫu nội bộ",
          ]),
      );
      download(op === "pay" ? b.settings.paymentLabel : "Doi-chieu-MISA", [
        ["Nhóm", "Mã", "Tên", "Kỳ", "Thực lĩnh", "Loại"],
        ...lines,
      ]);
    }
    return saved;
  };
  const fmt = (n: number) => (show ? money(n) : "••••");
  const cards = [
    { name: "Nhân viên", value: c.staff.length, Icon: Users },
    { name: "Chưa đủ công", value: count, Icon: CalendarDays },
    {
      name: hr ? "Đủ công" : stage < 2 ? "Có tạm ứng" : "Dòng cần sửa",
      value: hr
        ? c.inputs.filter((x) => x.days === standard).length
        : stage < 2
          ? c.inputs.filter((x) => x.advance).length
          : issues.length,
      Icon: AlertCircle,
    },
    {
      name: hr
        ? "Chưa có công"
        : isLocked
          ? "Chưa xác nhận"
          : stage < 2
            ? "Đã có công"
            : "Thực lĩnh · đ",
      value: hr
        ? c.inputs.filter((x) => !x.days).length
        : isLocked
          ? pending.length + missing
          : stage < 2
            ? c.inputs.filter((x) => x.days > 0).length
            : issues.length
              ? "Chờ sửa"
              : fmt(sum.net),
      Icon: hr || isLocked ? ClipboardCheck : Wallet,
    },
  ];
  const selectTab = (s: string) => {
    view(s);
    focus(0);
    go(0);
  };
  const stale =
    !hr &&
    (stage === 2 || stage === 3) &&
    !calculationCurrent(c, b, ctx.catalog);
  const fallback =
    isLocked && !missing
      ? "Đã lập đủ phiếu. Kiểm tra các phản hồi còn mở."
      : next[stage];
  const editable = finance && stage < 3;
  const act = () => {
    if (obsolete)
      return (
        <button
          onClick={() =>
            select(
              b.periods.find(
                (x) => x.status === 5 && x.adjusts === c.id && !x.deleted,
              )!.id,
            )
          }
        >
          Mở kỳ điều chỉnh
        </button>
      );
    if (hr && stage === 0)
      return (
        <button className="p-primary" onClick={() => set("seal")}>
          Chốt công
        </button>
      );
    if (finance) {
      if (stage === 1)
        return (
          <button className="p-primary" onClick={() => status("calculate")}>
            Tính lương
          </button>
        );
      if (stage === 2)
        return (
          <button
            className="p-primary"
            disabled={stale || !!issues.length}
            onClick={() => set("submit")}
          >
            Trình duyệt
          </button>
        );
      if (stage === 4)
        return (
          <button className="p-primary" onClick={() => set("lock")}>
            Khóa kỳ
          </button>
        );
      if (isLocked && missing)
        return (
          <button className="p-primary" onClick={() => set("publish")}>
            Phát hành phiếu
          </button>
        );
    }
    if (role === "director" && stage === 3)
      return (
        <>
          <button onClick={() => set("return")}>Trả lại</button>
          <button
            className="p-primary"
            disabled={stale}
            onClick={() => approve(c)}
          >
            Phê duyệt
          </button>
        </>
      );
    if (switchRole && need !== role)
      return (
        <button className="p-primary" onClick={() => switchRole(need)}>
          Chuyển sang {actors[need]}
          <ChevronRight />
        </button>
      );
    if (switchRole && isLocked && !missing)
      return (
        <button className="p-primary" onClick={() => switchRole("employee")}>
          Xem vai Nhân viên
        </button>
      );
  };

  return (
    <SheetDrop feature="payroll" target=".rk-data" label="dữ liệu đầu vào kỳ lương"
      open={canEdit && data && !form && !ctx.busy ? () => { edit(undefined); set("input"); } : undefined}>
      <div className="rk-steps">
        {steps.map((s, i) => (
          <span
            key={s}
            className={i === stage ? "now" : i < stage ? "past" : ""}
          >
            <b>{i < stage ? "✓" : i + 1}</b>
            {s}
          </span>
        ))}
      </div>
      <section className="rk-next">
        <div>
          <h2>
            {actors[need]} · {steps[stage]}
          </h2>
          {stale ? (
            <p role="alert" className="rk-error">
              {stage === 2
                ? "Dữ liệu tính lương đã thay đổi. Kế toán cần chọn Tính lại trước khi trình."
                : "Dữ liệu tính lương đã thay đổi. Giám đốc cần chọn Trả lại để Kế toán tính và trình lại."}
            </p>
          ) : (
            <p>
              {obsolete
                ? "Kỳ đã có bảng điều chỉnh thay thế. Chỉ dùng để tra cứu."
                : fallback}
            </p>
          )}
          {c.reason && <p className="rk-error">Lý do xử lý lại · {c.reason}</p>}
        </div>
        <div className="rk-tools">{act()}</div>
      </section>
      <div className="rk-stats">
        {cards.map(({ name, value, Icon }, i) => (
          <button
            key={i}
            aria-pressed={metric === i}
            onClick={() => {
              focus(i === metric ? 0 : i);
              go(0);
              if (i === 3 && isLocked && !hr) view("Phiếu lương");
              if (i === 2 && stage >= 2 && !hr) view("Bảng lương");
            }}
          >
            <span>
              <Icon />
              {name}
            </span>
            <strong>{value}</strong>
          </button>
        ))}
      </div>
      {b.settings.insuranceReminder &&
        finance &&
        c.staff.some((e) => e.insured && !e.base) && (
          <p className="rk-error">Có hồ sơ chưa có lương đóng bảo hiểm.</p>
        )}
      {b.settings.remind &&
        finance &&
        pending.some((s) => s.due < dateVN(new Date().toISOString())) && (
          <p className="rk-error">
            Đã quá hạn xác nhận. Mở Phiếu lương để nhắc từng người.
          </p>
        )}
      {!!issues.length && (
        <p className="rk-error">
          {issues[0].employee.name} · {issues[0].issue}
        </p>
      )}
      <div className="rk-card rk-data">
        <div className="rk-tools">
          {!hr &&
            ["Dữ liệu đầu vào", "Bảng lương", "Phiếu lương"].map((s, i) => (
              <button
                key={s}
                aria-pressed={active === s}
                disabled={i === 1 ? stage < 2 : i === 2 ? !isLocked : false}
                onClick={() => selectTab(s)}
              >
                {s}
              </button>
            ))}
          <span>
            {formatMonth(c.month)} · {standard} công chuẩn · {c.unit}
          </span>
          {!hr && (
            <button onClick={() => reveal(!show)}>
              {show ? <EyeOff /> : <Eye />}
              {show ? "Ẩn tiền" : "Hiện tiền"}
            </button>
          )}
        </div>
        <div className="rk-tools px-filters">
          {metric >= 4 && (
            <strong>
              {metric === 4
                ? "Phiếu quá hạn xác nhận"
                : "Phiếu quá hạn hoặc có khiếu nại"}
            </strong>
          )}
          <input
            aria-label="Tìm nhân viên"
            value={q}
            type="search"
            placeholder="Tìm tên, mã, vị trí…"
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
          <select
            aria-label="Lọc đơn vị"
            value={unit}
            onChange={(e) => {
              filter(e.target.value);
              go(0);
            }}
          >
            <option value="">Mọi đơn vị</option>
            {Array.from(new Set(c.staff.map((e) => e.unit))).map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
          <button
            onClick={() => {
              search("");
              filter("");
              focus(0);
              go(0);
            }}
          >
            Bỏ lọc
          </button>
          {isLocked && !hr && (
            <button
              disabled={!show || (!finance && !c.reviews?.length)}
              onClick={() => set("compare")}
            >
              Đối chiếu MISA
              {c.reviews?.length
                ? c.reviews[0].notes.length
                  ? " · Đã giải trình"
                  : " · Đã khớp"
                : ""}
            </button>
          )}
          {canEdit && data && (
            <button
              className="px-choose"
              onClick={() => {
                edit(undefined);
                set("input");
              }}
            >
              <FileUp />
              Nhập Excel
            </button>
          )}
          {editable && stage > 0 && (
            <button onClick={() => set("reopen")}>Mở lại công</button>
          )}
          {editable && stage === 2 && (
            <button onClick={() => status("calculate")}>Tính lại</button>
          )}
          {finance && stage === 0 && (
            <button onClick={() => set("bin")}>Bỏ kỳ</button>
          )}
          {finance && stage >= 2 && (
            <button
              disabled={!show || !!issues.length}
              onClick={async () => {
                if (await send({ op: "export", period }))
                  download("Luong-" + c.month, sheet(c));
              }}
            >
              <FileDown />
              Xuất cả bảng
            </button>
          )}
          {finance && isLocked && !obsolete && (
            <>
              <button onClick={() => set("adjust")}>Điều chỉnh</button>
              {!c.adjusts && (
                <>
                  <button
                    disabled={c.handed || !show}
                    onClick={() => set("handoff")}
                  >
                    {c.handed ? "Đã lập gói" : "Gói MISA mẫu"}
                  </button>
                  <button disabled={c.paid || !show} onClick={() => set("pay")}>
                    {c.paid ? "Đã chi mẫu" : "Chi trả mẫu"}
                  </button>
                </>
              )}
              {c.slips.some((s) => s.state === "Hẹn giờ") && (
                <button onClick={() => status("dispatch")}>
                  Phát hành đến hạn
                </button>
              )}
            </>
          )}
        </div>
        {!isSlip ? (
          <PayGrid
            key={active}
            c={c}
            hr={hr}
            standard={standard}
            data={data}
            show={show}
            list={list}
            page={page}
            sort={sort}
            onSort={() => order(sort === 1 ? -1 : 1)}
            onOpen={
              data && canEdit
                ? (_, x) => {
                    edit(x);
                    set("input");
                  }
                : show && rows.length
                  ? (id) => {
                      choose(id);
                      set("slip");
                    }
                  : undefined
            }
          />
        ) : (
          <div className="rk-table">
            <table>
              <thead>
                <tr>
                  <th>
                    <button onClick={() => order(sort === 1 ? -1 : 1)}>
                      Nhân viên {sort === 1 ? "↑" : "↓"}
                    </button>
                  </th>
                  {[
                    "Trạng thái",
                    "Email mẫu",
                    "Thời điểm gửi",
                    "Hạn xác nhận",
                    "Đã xem",
                    "Xử lý",
                  ].map((s, i) => (
                    <th key={i}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.slice(page * 20, page * 20 + 20).map((e) => {
                  const i = c.staff.indexOf(e),
                    r = rows[i],
                    s = c.slips.find((s) => s.person === e.id);
                  const name = (
                    <>
                      {e.name}
                      <small>
                        {e.id} · {e.job}
                      </small>
                    </>
                  );
                  return (
                    <tr key={e.id}>
                      <td>
                        {r && show ? (
                          <button
                            onClick={() => {
                              choose(e.id);
                              set("slip");
                            }}
                          >
                            {name}
                          </button>
                        ) : (
                          name
                        )}
                      </td>
                      <td>
                        {s?.obsolete
                          ? "Đã thay thế"
                          : (s?.state ?? "Chưa phát hành")}
                      </td>
                      <td>
                        {s?.presentation?.recipient ??
                          (b.people.find((person) => person.id === e.id)
                            ?.email ||
                            "Thiếu email")}
                      </td>
                      <td>
                        {s
                          ? new Date(s.sent).toLocaleString("vi-VN", {
                              timeZone: "Asia/Ho_Chi_Minh",
                            })
                          : "—"}
                      </td>
                      <td>{s?.due ?? "—"}</td>
                      <td>
                        {s?.viewed
                          ? new Date(s.viewed).toLocaleString("vi-VN", {
                              timeZone: "Asia/Ho_Chi_Minh",
                            })
                          : "—"}
                      </td>
                      <td>
                        {finance &&
                          s &&
                          !s.obsolete &&
                          s.state !== "Hẹn giờ" &&
                          s.state !== "Đã xác nhận" &&
                          (s.state === "Khiếu nại" ? (
                            <button
                              onClick={() => {
                                choose(e.id);
                                set("answer");
                              }}
                            >
                              Phản hồi
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() =>
                                  send({ op: "remind", period, person: e.id })
                                }
                              >
                                Nhắc ({s.reminders})
                              </button>
                              <button
                                onClick={() =>
                                  send({ op: "resend", period, person: e.id })
                                }
                              >
                                Gửi lại mẫu ({s.resends ?? 0})
                              </button>
                            </>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="rk-tools">
          <span>
            {list.length} nhân viên ·{" "}
            {data && canEdit
              ? "Bấm tên để nhập từng người"
              : hr
                ? "Đã chốt công"
                : "Đơn vị tiền · đồng"}
          </span>
          {list.length > 20 && (
            <>
              <button disabled={!page} onClick={() => go(page - 1)}>
                Trước
              </button>
              <button
                disabled={20 * (page + 1) >= list.length}
                onClick={() => go(page + 1)}
              >
                Sau
              </button>
            </>
          )}
          {rows.length > 0 && !issues.length && (
            <b>Toàn kỳ · Thực lĩnh {fmt(sum.net)} đ</b>
          )}
        </div>
      </div>
      {form === "input" && (
        <InputForm
          ctx={ctx}
          c={c}
          line={line}
          close={close}
          onCalculated={() => {
            selectTab("Bảng lương");
            search("");
            filter("");
          }}
        />
      )}
      {form === "compare" && <Compare ctx={ctx} c={c} close={close} />}
      {form === "publish" && <Release ctx={ctx} c={c} close={close} />}
      {form === "adjust" && (
        <Create
          ctx={ctx}
          adjust={c}
          created={(b: Book) => select(b.periods[0].id)}
          close={close}
        />
      )}
      {form === "slip" && target && (
        <SlipView ctx={ctx} c={c} r={target} close={close} />
      )}
      {reason && (
        <Ask
          title={
            form === "answer"
              ? "Phản hồi · " + slip?.question
              : form === "return"
                ? "Trả lại"
                : "Mở lại công"
          }
          close={close}
          save={(reason) =>
            send(
              form === "answer"
                ? { op: "answer", person, reason, period }
                : { op: form as "return" | "reopen", period, reason },
            )
          }
        />
      )}
      {["seal", "submit", "lock", "pay", "handoff", "bin"].includes(form) && (
        <Form
          title={operations[form as Action["op"]]}
          close={close}
          label="Xác nhận"
          save={() => status(form as Parameters<typeof status>[0])}
        >
          <h3>
            {c.name} · {c.staff.length} nhân viên
          </h3>
          <p>
            {
              (
                {
                  seal:
                    "Sau khi chốt, chỉ Kế toán có thể mở lại công. Có " +
                    count +
                    " người chưa đủ công.",
                  submit:
                    "Kiểm tra xong trước khi chuyển Giám đốc. Không thể sửa trong lúc chờ.",
                  lock: "Kết quả sẽ được cố định. Thay đổi sau đó cần tạo kỳ điều chỉnh.",
                  pay: "Chỉ ghi nhận và tải bảng kê thử. Không chuyển tiền.",
                  handoff: "Tải tệp đối chiếu nội bộ. Không kết nối MISA.",
                  bin: "Đưa vào thùng rác. Có thể khôi phục từ Nhật ký.",
                } as Record<string, string>
              )[form]
            }
          </p>
        </Form>
      )}
    </SheetDrop>
  );
}
