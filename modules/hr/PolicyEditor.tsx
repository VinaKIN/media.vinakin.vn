import { useState } from "react";
import { History, PencilLine } from "lucide-react";
import { Drawer, Panel, useHr, type Page, num } from "./ui";
import type { Policy, Org } from "./types";
import { organs } from "./types";
import { stamp, vietnam } from "./logic/calendar";
import { changedFields, isRule, policyKeys, sections, type Rule } from "./logic/settings";
import { ancestors, defaultOptions, defaultPolicy, effective } from "./logic/rules";
import { impactOf } from "./logic/regulations";
import type { Options } from "./attendance-options";
import { initialOvertime, type Overtime } from "./overtime-options";
import { OvertimeTabs, overtimeChanges } from "./OvertimeTabs";
import { LeaveTabs, leaveChanges } from "./LeaveTabs";
import { PunctualityTabs, punctualityChanges } from "./PunctualityTabs";
import { initialPunctuality, type Punctuality } from "./punctuality-options";
import { initialLeave, type LeaveOptions } from "./leave-options";
import { AttendanceTabs } from "./AttendanceTabs";
import { captions, choices } from "./RuleFields";
import { actionNames } from "./storage";
import { RequestRules, requestChanges } from "./RequestRules";
import { defaultRequests, type RequestOptions } from "./request-options";

const titles: Record<keyof Policy, string> = {
  standard: "Công chuẩn nhập tay",
  annual: "Phép năm mẫu (ngày)",
  longAbsence: "Cảnh báo vắng liên tục (ngày)",
  tolerance: "Dung sai mỗi đầu ca (phút)",
  weekday: "Ngày thường (%)",
  rest: "Ngày nghỉ (%)",
  holiday: "Ngày lễ (%)",
  radius: "Bán kính mặc định",
  accuracy: "Sai số GPS tối đa (m)",
  outside: "Cho chấm ngoài khung giờ, không gắn cờ về giờ",
  holidays: "Lịch nghỉ lễ",
  remote: "Cho đăng ký làm từ xa",
};
const areas = Object.keys(organs) as Org[];
const display = (p: Policy, k: keyof Policy) => {
  const v = p[k];
  if (typeof v === "number") return num(v);
  if (typeof v === "boolean") return v ? "Bật" : "Tắt";
  if (Array.isArray(v)) return v.map(stamp).join(", ") || "Chưa đặt";
  return areas.map((a) => a + " " + v[a] + " m").join(" · ");
};
const guide: Record<Rule, { text: string; notes: string[]; pages: [Page, string][] }> = {
  attendance: {
    text: "Xác minh vị trí tại văn phòng, xưởng gia công và điểm lắp đặt.",
    notes: [
      "Mỗi người dùng một máy đã đăng ký. Lấy GPS và ảnh lúc Vào hoặc Ra. QR hỗ trợ xác định điểm.",
      "Bán kính riêng của công trình được ưu tiên. Sai điều kiện hoặc mất mạng thì chuyển quản lý xem. Mốc đã ghi giữ nguyên.",
      "Mỗi ngày một cặp Vào/Ra. Check-in đi tuyến của nhân viên kinh doanh không thay cho chấm công.",
    ],
    pages: [
      ["punch", "Chấm công"],
      ["devices", "Thiết bị"],
      ["shifts", "Ca làm việc"],
    ],
  },
  overtime: {
    text: "Đối chiếu giờ gia công, vận chuyển và lắp đặt ngoài ca.",
    notes: [
      "Mặc định tính phần giao giữa đơn được duyệt và mốc hợp lệ. Áp dụng quy định theo ngày và đơn vị.",
      "Tách ngày thường, ngày nghỉ và ngày lễ. Hệ số mẫu dùng trên bảng công. Tiền lương chưa được tính ở đây.",
    ],
    pages: [
      ["requests", "Đơn từ"],
      ["summary", "Bảng công tổng hợp"],
    ],
  },
  leave: {
    text: "Theo dõi quỹ phép và bàn giao việc khi vắng mặt.",
    notes: [
      "Phép đã cộng, đã dùng, đang giữ và còn lại được đối chiếu theo năm. Đơn chỉ tính công khi đã duyệt đủ cấp và đủ quy định.",
      "Lịch riêng và ngày lễ đã xác nhận áp dụng theo ngày hiệu lực. Hạn báo trước tính theo lịch làm việc.",
      "Kết hôn tối đa 3 ngày, con kết hôn tối đa 1 ngày, tính riêng với phép năm. Nghỉ từ một ngày có phân công cần bàn giao.",
    ],
    pages: [
      ["leaves", "Quỹ phép"],
      ["plan", "Kế hoạch nghỉ"],
      ["reports", "Báo cáo vắng"],
    ],
  },
  punctuality: {
    text: "Đối chiếu giờ vào và ra theo ca, kể cả ca kho và ca công trình.",
    notes: [
      "Chỉ điều chỉnh giờ theo đơn được duyệt. Tính riêng từng đầu ca và không tự trừ tiền.",
      "Ca sáng thứ Bảy dùng mốc kết thúc riêng. Ngày có nghỉ nửa buổi dùng giờ của buổi còn lại.",
    ],
    pages: [
      ["detail", "Bảng công chi tiết"],
      ["shifts", "Danh mục ca"],
    ],
  },
  requests: {
    text: "Phân luồng nghỉ phép, đổi ca, đi công tác và làm từ xa.",
    notes: [
      "Trưởng bộ phận duyệt trước. Nghỉ từ 3 ngày làm việc thêm Giám đốc. Đơn của trưởng bộ phận chuyển Giám đốc.",
      "Công tác đạt ngưỡng mẫu cần thêm Kế toán và Giám đốc. Người lập không tự duyệt, kể cả khi được ủy quyền.",
      "Đơn một cấp đủ điều kiện được chuyển Giám đốc khi quá 24 giờ hoặc có ủy quyền. Đơn nhiều cấp giữ đúng trình tự.",
    ],
    pages: [
      ["requests", "Đơn từ"],
      ["approval", "Phê duyệt"],
    ],
  },
};
function Scope({
  unit,
  from,
  change,
}: {
  unit: string;
  from: string;
  change: (unit: string, from: string) => void;
}) {
  const { db } = useHr();
  return (
    <div className="hr-pair">
      <label>
        Phạm vi
        <select value={unit} onChange={(e) => change(e.target.value, from)}>
          <option value="">Toàn công ty</option>
          {db.units?.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Ngày hiệu lực *
        <input
          type="date"
          required
          min="2000-01-01"
          max="2100-12-31"
          value={from}
          onChange={(e) => {
            if (e.target.value && e.target.validity.valid) change(unit, e.target.value);
          }}
        />
      </label>
    </div>
  );
}
function describe(k: keyof Options, o: Options) {
  const v = o[k],
    none = "Chưa đặt";
  if (typeof v === "boolean") return v ? "Bật" : "Tắt";
  if (k === "targets") return o.targets.map((t) => t.key + " · " + num(t.days) + " công").join(", ") || none;
  if (k === "layouts")
    return (
      (["detail", "summary"] as const)
        .flatMap((s) =>
          o.layouts[s]
            ? [
                (s === "detail" ? "Chi tiết" : "Tổng hợp") +
                  " · " +
                  o.layouts[s]!.map(
                    (c) => c.label + (c.visible ? "" : " (ẩn)") + (c.formula ? " = " + c.formula : ""),
                  ).join(", "),
              ]
            : [],
        )
        .join(" / ") || "Mặc định"
    );
  if (k === "machines")
    return (
      o.machines
        .map((m) =>
          [
            m.id,
            m.name,
            m.brand,
            m.site,
            m.active ? "Đang dùng" : "Ngừng dùng",
            ...m.codes.map((c) => c.code + " → " + (c.employee || "Chưa ghép")),
          ].join(" · "),
        )
        .join(", ") || none
    );
  if (k === "qrCodes")
    return (
      o.qrCodes
        .map((q) => q.site + " · " + q.token + " · " + (q.revoked ? "Thu hồi" : stamp(q.expires)))
        .join(", ") || none
    );
  if (k === "methods")
    return (
      Object.entries(o.methods)
        .map(
          ([id, g]) =>
            (({ qr: "QR", document: "Tài liệu", wifi: "Wi-Fi", face: "Khuôn mặt", review: "Quản lý" })[id] ??
              id) +
            " · " +
            ([...g.units, ...g.people].join(", ") || "Tất cả"),
        )
        .join(" / ") || none
    );
  return choices[k]?.[String(v)] ?? String(v);
}
function changes(section: Rule, before: Policy, after: Policy, old?: Options, next?: Options) {
  const keys: readonly (keyof Policy)[] =
    section === "attendance" ? [...policyKeys.attendance, "remote"] : policyKeys[section];
  const lines = changedFields(before, after)
    .filter((k) => keys.includes(k))
    .map((k) => titles[k] + " · " + display(before, k) + " → " + display(after, k));
  if (old && next)
    for (const k of Object.keys(captions) as (keyof Options)[])
      if (JSON.stringify(old[k]) !== JSON.stringify(next[k]))
        lines.push(captions[k] + " · " + describe(k, old) + " → " + describe(k, next));
  return lines;
}
export function RulePage({ section }: { section: Rule }) {
  const { db, go, hr, show, label, today } = useHr();
  const [unit, setUnit] = useState(""),
    [from, setFrom] = useState(today),
    [tab, select] = useState(0);
  const { current, policy, options, overtime, leave, punctuality, calculation, requests } = effective(
      db,
      unit,
      from,
    ),
    edition = current[section];
  const keys: readonly (keyof Policy)[] = policyKeys[section],
    meta = guide[section];
  const legacy = (db.policyHistory ?? []).flatMap((v, i) => {
    if (db.regulations?.history.some((r) => r.section === section && r.at === v.at && r.actor === v.actor))
      return [];
    const lines = changes(section, v.before, v.after);
    return lines.length
      ? [{ number: i + 2, by: actionNames[v.source], at: v.at, actor: v.actor, lines }]
      : [];
  });
  const recent = (db.regulations?.history ?? [])
    .filter((v) => v.section === section && ancestors(db, unit).includes(v.unit))
    .map((v) => ({
      number: v.version,
      at: v.at,
      actor: v.actor,
      by: (db.units?.find((u) => u.id === v.unit)?.name ?? "Toàn công ty") + " · từ " + stamp(v.from),
      lines: v.inherit
        ? ["Trở lại kế thừa"]
        : changes(section, v.priorPolicy, v.policy, v.priorOptions, v.options).concat(
            overtimeChanges(v.priorOvertime, v.overtime),
            leaveChanges(v.priorLeave, v.leave),
            punctualityChanges(v.priorPunctuality, v.punctuality),
            requestChanges(v.priorRequests, v.requests),
          ),
    }));
  const history = [...legacy, ...recent].sort((a, b) => b.at.localeCompare(a.at) || b.number - a.number);
  const scope = db.units?.find((u) => u.id === edition?.unit)?.name ?? "Toàn công ty";
  return (
    <div className="h-stack">
      <Panel
        title={sections[section]}
        action={
          hr ? (
            <button
              className="h-main"
              onClick={() => show({ type: "settings", id: section, unit, day: from, tab })}
            >
              <PencilLine size={15} />
              Điều chỉnh
            </button>
          ) : (
            <small>Chỉ xem</small>
          )
        }
      >
        <div className="hs-body">
          <Scope
            unit={unit}
            from={from}
            change={(u, d) => {
              setUnit(u);
              setFrom(d);
            }}
          />
          <div className="hs-meta">
            <span>
              {unit && edition?.unit !== unit ? "Kế thừa" : "Riêng"} · {scope} · v
              {edition?.version ?? legacy.at(-1)?.number ?? 1}
            </span>
            <small>
              {edition ? "Từ " + stamp(edition.from) + " · " + label(edition.actor) : "Quy định mẫu"}
            </small>
          </div>
          {section === "attendance" ? (
            <AttendanceTabs {...{ policy, options, unit, from, tab, select }} />
          ) : section === "overtime" ? (
            <OvertimeTabs {...{ overtime, policy, tab, select }} />
          ) : section === "leave" ? (
            <LeaveTabs {...{ policy, tab, select, from }} o={leave ?? initialLeave(policy.holidays)} />
          ) : section === "punctuality" ? (
            <PunctualityTabs
              {...{ tab, select }}
              partial={calculation.partialShift}
              tolerance={policy.tolerance}
              o={punctuality}
            />
          ) : section === "requests" ? (
            <RequestRules {...{ tab, select, from, unit }} o={requests} remote={policy.remote} />
          ) : (
            <>
              <p>{meta.text}</p>
              <div className="hs-values">
                {keys.map((k) => (
                  <div key={k}>
                    <small>{titles[k]}</small>
                    <b>{display(policy, k)}</b>
                  </div>
                ))}
              </div>
            </>
          )}
          {section === "requests" && (
            <button className="hs-go" onClick={() => show({ type: "groups" })}>
              Mở nhóm đề xuất
            </button>
          )}
          <details>
            <summary>Tác động tới đâu</summary>
            <ul>
              {meta.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </details>
          <h4>Đang được dùng ở</h4>
          <div className="h-wrap">
            {meta.pages.map(([k, n]) => (
              <button key={k} onClick={() => go(k)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      </Panel>
      <details className="h-box hs-history">
        <summary>
          <History size={16} />
          Lịch sử thay đổi ({history.length})
        </summary>
        {!history.length && <p>Chưa có thay đổi ở mục này.</p>}
        {history.map((v, i) => (
          <div key={i}>
            <b>
              v{v.number} · {label(v.actor)} · {v.by}
            </b>
            <small>
              {stamp(vietnam(v.at))} · {vietnam(v.at).slice(11)}
            </small>
            {v.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        ))}
      </details>
    </div>
  );
}

export function PolicyEditor() {
  const { overlay, hr, today } = useHr(),
    section = overlay?.id ?? "";
  if (!hr || !isRule(section)) return <Drawer title="Quy định">Bạn chưa có quyền chỉnh quy định.</Drawer>;
  return (
    <Editor
      section={section}
      initial={{ unit: overlay?.unit ?? "", from: overlay?.day ?? today, tab: overlay?.tab ?? 0 }}
    />
  );
}
function Editor({
  section,
  initial,
}: {
  section: Rule;
  initial: { unit: string; from: string; tab: number };
}) {
  const { db, notice, save, today } = useHr();
  const [base] = useState(db);
  const [unit, setUnit] = useState(initial.unit),
    [from, setFrom] = useState(initial.from),
    [tab, select] = useState(initial.tab);
  const current = effective(base, unit, from);
  const [policy, setPolicy] = useState(current.policy),
    [options, setOptions] = useState(current.options);
  const [overtime, setOvertime] = useState(current.overtime);
  const [punctuality, setPunctuality] = useState(current.punctuality);
  const [requests, setRequests] = useState(current.requests);
  const patchRequests = (next: RequestOptions) => {
    setRequests(next);
    mark(true);
    fail("");
  };
  const patchTime = (v: Partial<Punctuality>) => {
    setPunctuality((o) => ({ ...o, ...v }));
    mark(true);
    fail("");
  };
  const patchOT = (next: Partial<Overtime>) => {
    setOvertime({ ...overtime, ...next });
    mark(true);
    fail("");
  };
  const [leave, setLeave] = useState(() => current.leave ?? initialLeave(current.policy.holidays));
  const patchLeave = (v: Partial<LeaveOptions>) => {
    setLeave((o) => ({ ...o, ...v }));
    mark(true);
    fail("");
  };
  const [dirty, mark] = useState(false),
    [inherit, reset] = useState(false);
  const [review, check] = useState<ReturnType<typeof impactOf>>();
  const [error, fail] = useState("");
  const edit = (v: Partial<Policy>) => {
    setPolicy({ ...policy, ...v });
    mark(true);
  };
  const patch = (v: Partial<Options>) => {
    setOptions({ ...options, ...v });
    mark(true);
  };
  function change(u: string, d: string) {
    if (dirty && unit !== u && !window.confirm("Đổi phạm vi và bỏ bản đang sửa?")) return;
    if (unit !== u || !dirty) {
      const next = effective(base, u, d);
      setPolicy(next.policy);
      setLeave(next.leave ?? initialLeave(next.policy.holidays));
      setOptions(next.options);
      setOvertime(next.overtime);
      setPunctuality(next.punctuality);
      setRequests(next.requests);
      mark(false);
      reset(false);
    }
    setUnit(u);
    setFrom(d);
    fail("");
  }
  const lines = changes(
    section,
    current.policy,
    policy,
    section === "attendance" ? current.options : undefined,
    options,
  ).concat(
    section === "requests"
      ? requestChanges(current.requests, requests)
      : section === "punctuality"
        ? punctualityChanges(current.punctuality, punctuality)
        : section === "leave"
          ? leaveChanges(current.leave ?? initialLeave(current.policy.holidays), leave)
          : section === "overtime"
            ? overtimeChanges(current.overtime, overtime)
            : [],
  );
  const command = {
    action: "regulation" as const,
    section,
    from,
    unit,
    policy,
    options: section === "attendance" ? options : undefined,
    overtime: section === "overtime" ? overtime : undefined,
    leave: section === "leave" ? leave : undefined,
    punctuality: section === "punctuality" ? punctuality : undefined,
    requests: section === "requests" ? requests : undefined,
    inherit,
  };
  function submit() {
    if (base.rev !== db.rev) return notice("Dữ liệu đã đổi. Hãy mở lại quy định.");
    if (review) {
      void save(command, "Đã lưu phiên bản từ " + stamp(from) + ".");
      return;
    }
    if (!inherit && !lines.length) return fail("Chưa có thay đổi.");
    if (Object.values(db.periods).some((m) => !m.locked))
      return fail("Cần hoàn tất kỳ đang xác nhận trước khi đổi quy định.");
    try {
      check(impactOf(base, command, today));
      fail("");
      notice("");
    } catch (err) {
      fail(
        err instanceof Error && err.name !== "ZodError"
          ? err.message
          : "Kiểm tra trường bắt buộc, số liệu và ngày hợp lệ ở các mục.",
      );
    }
  }
  function restore() {
    if (
      !window.confirm(
        unit ? "Trở lại kế thừa từ ngày đã chọn?" : "Lấy lại mặc định của nhóm này? Chỉ áp dụng sau khi lưu.",
      )
    )
      return;
    const parent = db.units?.find((u) => u.id === unit)?.parent ?? "";
    const next = unit
      ? effective(base, parent, from)
      : {
          options: defaultOptions,
          policy: defaultPolicy,
          leave: initialLeave(),
          overtime: initialOvertime(defaultPolicy),
          punctuality: initialPunctuality(),
          requests: defaultRequests(),
        };
    setOvertime(next.overtime);
    setPunctuality(next.punctuality);
    setRequests(next.requests);
    setOptions(next.options);
    setLeave(next.leave ?? initialLeave(next.policy.holidays));
    setPolicy({ ...policy, ...Object.fromEntries(policyKeys[section].map((k) => [k, next.policy[k]])) });
    reset(!!unit);
    mark(true);
  }
  return (
    <Drawer
      wide
      changed={dirty}
      title={sections[section]}
      submit={review ? "Lưu" : "Xem tác động"}
      onSubmit={submit}
    >
      {review ? (
        <div className="h-stack" aria-live="polite">
          <h3>Tác động trước khi lưu</h3>
          <div className="h-note">
            <b>
              {review.people} nhân viên · {review.days} ngày công chưa khóa
            </b>
            <p>
              {stamp(from)} – {stamp(review.until)} · {review.locked} kỳ đã khóa giữ nguyên.
            </p>
          </div>
          {inherit && <p>Trở về kế thừa quy định cấp trên.</p>}
          {lines.map((line) => (
            <p className="hr-diff" key={line}>
              {line}
            </p>
          ))}
          <details>
            <summary>Danh sách ngày tính lại</summary>
            {review.affected.map((a) => (
              <p key={a.employee}>
                {base.employees.find((x) => x.id === a.employee)?.name} · {a.dates.map(stamp).join(", ")}
              </p>
            ))}
          </details>
          <small>Giữ nguyên mốc gốc, quỹ phép đã cấp và các quyết định duyệt.</small>
          <button type="button" onClick={() => check(undefined)}>
            Chỉnh lại
          </button>
        </div>
      ) : (
        <>
          <Scope unit={unit} from={from} change={change} />
          <div className="h-wrap">
            <button type="button" onClick={restore}>
              Lấy lại mặc định
            </button>
            <small>{unit ? "Kế thừa từ cấp trên" : "Quy định mẫu"} · Không đổi kỳ khóa</small>
          </div>
          {inherit ? (
            <div className="h-note">
              Sẽ kế thừa từ cấp trên.{" "}
              <button type="button" onClick={() => reset(false)}>
                Tùy chỉnh riêng
              </button>
            </div>
          ) : section === "attendance" ? (
            <AttendanceTabs {...{ unit, from, policy, options, patch, edit, tab, select }} />
          ) : section === "overtime" ? (
            <OvertimeTabs {...{ overtime, policy, tab, select, edit }} patch={patchOT} />
          ) : section === "leave" ? (
            <LeaveTabs {...{ policy, tab, select, from, edit }} o={leave} patch={patchLeave} />
          ) : section === "punctuality" ? (
            <PunctualityTabs
              {...{ tab, select }}
              partial={current.calculation.partialShift}
              tolerance={policy.tolerance}
              o={punctuality}
              patch={patchTime}
              common={(tolerance) => edit({ tolerance })}
            />
          ) : (
            <RequestRules
              {...{ tab, select, unit, from }}
              o={requests}
              patch={patchRequests}
              remote={policy.remote}
              toggle={(remote) => edit({ remote })}
            />
          )}
          {error && (
            <p role="alert" className="h-warn">
              {error}
            </p>
          )}
        </>
      )}
    </Drawer>
  );
}
