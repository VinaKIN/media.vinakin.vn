import { useState } from "react";
import { GitBranch, LockKeyhole, ClipboardList, SlidersHorizontal } from "lucide-react";
import { useHr } from "./ui";
import { isLeave, kinds, roles, type Kind, type Role } from "./types";
import { ruleFor, type RequestOptions, type RequestRule } from "./request-options";
import { levels, sampleLimit } from "./logic/commands";
import { approvalPath } from "./logic/request-rules";
import { ancestors } from "./logic/rules";
import { roleOf } from "./logic/calendar";

const allKinds = (Object.keys(kinds) as Kind[]).filter((k) => k !== "DI_MUON_VE_SOM");
const sizes = {
  fixes: "Cập nhật công · ngày/tháng",
  incidents: "Trễ và sớm · lần/tháng",
  minutes: "Trễ và sớm · phút/tháng",
  remoteDays: "Làm từ xa · số ngày",
  swaps: "Đổi ca · lần/tháng",
};
const labels = {
  ...sizes,
  convert: "Quy đổi ngày nghỉ",
  unpaid: "Nghỉ không lương",
  period: "Chu kỳ làm từ xa",
};
const choices = (items: Record<string, string>) =>
  Object.entries(items).map(([k, v]) => (
    <option value={k} key={k}>
      {v}
    </option>
  ));
const names: Record<string, string> = {
  allow: "Cho phép",
  warn: "Nhắc",
  deny: "Chặn",
  month: "Tháng",
  week: "Tuần",
  eight: "Chia 8 giờ",
  shift: "Theo ca",
};
export function requestChanges(a?: RequestOptions, b?: RequestOptions) {
  if (!a || !b) return [];
  const show = (v: string | number | null) => (v === null ? "Không giới hạn" : (names[v] ?? String(v)));
  const lines = (Object.keys(labels) as (keyof typeof labels)[]).flatMap((k) =>
    a[k] !== b[k] ? [labels[k] + " · " + show(a[k]) + " → " + show(b[k])] : [],
  );
  const props: Record<keyof RequestRule, string> = {
    kind: "Loại đơn",
    enabled: "Tiếp nhận",
    hours: "Hạn duyệt",
    proxies: "Lập hộ",
    reverse: "Thu hồi",
    adjust: "Sửa số ngày",
    before: "Nộp trước",
    after: "Nộp bù",
    fields: "Trường bổ sung",
    reasons: "Lý do mẫu",
    defaultReason: "Lý do mặc định",
    proof: "Chứng từ",
    steps: "Luồng bổ sung",
  };
  for (const k of allKinds) {
    const old = ruleFor(a, k),
      next = ruleFor(b, k);
    const changed = (Object.keys(props) as (keyof RequestRule)[]).filter(
      (field) => JSON.stringify(old[field]) !== JSON.stringify(next[field]),
    );
    if (changed.length) lines.push(kinds[k] + " · " + changed.map((field) => props[field]).join(", "));
  }
  return lines;
}
const tabs = [
  ["Chung", SlidersHorizontal],
  ["Thông tin đơn", ClipboardList],
  ["Quy trình duyệt", GitBranch],
] as const;
type Props = {
  o: RequestOptions;
  tab: number;
  select: (n: number) => void;
  unit: string;
  from: string;
  remote: boolean;
  toggle?: (v: boolean) => void;
  patch?: (o: RequestOptions) => void;
};
export function RequestRules({ o, tab, select, unit, from, remote, toggle, patch }: Props) {
  const { db } = useHr();
  const [kind, pick] = useState<Kind>("NGHI_PHEP"),
    [who, setWho] = useState(""),
    [days, setDays] = useState(1),
    [amount, setAmount] = useState(0);
  const rule = ruleFor(o, kind);
  const set = (v: Partial<RequestRule>) =>
    patch?.({ ...o, rules: [...o.rules.filter((r) => r.kind !== kind), { ...rule, ...v }] });
  const staff = db.employees.filter((p) => p.active);
  const applicants = staff.filter((p) => ancestors(db, p.unit ?? p.org).includes(unit));
  const employee = applicants.find((p) => p.id === who) ?? applicants[0];
  const picker = (list: typeof staff) =>
    list.map((p) => (
      <option key={p.id} value={p.id}>
        {p.name} · {roles[roleOf(p.id)]}
      </option>
    ));
  const demo = employee && { employee: employee.id, kind, from, amount, days };
  const flow = demo ? approvalPath(db, employee, demo, levels(demo, sampleLimit), rule) : [];
  const locked = !patch;
  const field = (key: keyof typeof sizes) => (
    <label key={key}>
      {sizes[key]}
      <input
        type="number"
        min={1}
        disabled={locked}
        placeholder="Không giới hạn"
        value={o[key] ?? ""}
        onChange={(e) => patch?.({ ...o, [key]: e.target.value ? +e.target.value : null })}
      />
    </label>
  );
  const update = (index: number, change: Partial<RequestRule["steps"][number]>) =>
    set({ steps: rule.steps.map((v, i) => (i === index ? { ...v, ...change } : v)) });
  return (
    <div className="h-stack">
      <div className="hr-tabs">
        {tabs.map(([title, Icon], i) => (
          <button key={title} type="button" aria-pressed={tab === i} onClick={() => select(i)}>
            <Icon size={16} />
            {title}
          </button>
        ))}
      </div>
      <label>
        Loại đơn
        <select value={kind} onChange={(e) => pick(e.target.value as Kind)}>
          {allKinds.map((k) => (
            <option key={k} value={k}>
              {kinds[k]}
              {!ruleFor(o, k).enabled ? " · Đã tắt" : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="h-note">
        <LockKeyhole size={15} /> Người lập và người hưởng không được tự duyệt. Đơn đã gửi giữ các bước duyệt
        tại ngày nộp.
      </div>
      {tab === 0 && (
        <>
          <section className="hr-part">
            <h4>{kinds[kind]}</h4>
            <label className="h-check">
              <input
                type="checkbox"
                disabled={locked}
                checked={rule.enabled}
                onChange={(e) => set({ enabled: e.target.checked })}
              />
              Tiếp nhận loại đơn này
            </label>
            <label className="h-check">
              <input
                type="checkbox"
                disabled={locked}
                checked={rule.reverse}
                onChange={(e) => set({ reverse: e.target.checked })}
              />
              Cho đề nghị thu hồi sau duyệt
            </label>
            <small>Bắt buộc nêu lý do và chờ quản lý xác nhận. Giữ nguyên kỳ đã khóa.</small>
            {isLeave(kind) && kind !== "BU" && (
              <label className="h-check">
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={rule.adjust}
                  onChange={(e) => set({ adjust: e.target.checked })}
                />
                Cho sửa số ngày nghỉ kèm lý do
              </label>
            )}
            <details>
              <summary>Người được lập hộ · {rule.proxies.length || "Đang tắt"}</summary>
              <p>Chỉ lập hộ trong phạm vi hồ sơ được xem. Bỏ chọn tất cả để tắt.</p>
              <div className="hr-fields">
                {staff
                  .filter((p) => roleOf(p.id) !== "employee" && roleOf(p.id) !== "accountant")
                  .map((p) => (
                    <label key={p.id} className="h-check">
                      <input
                        type="checkbox"
                        disabled={locked}
                        checked={rule.proxies.includes(p.id)}
                        onChange={(e) =>
                          set({
                            proxies: e.target.checked
                              ? [...rule.proxies, p.id]
                              : rule.proxies.filter((id) => id !== p.id),
                          })
                        }
                      />
                      {p.name} · {roles[roleOf(p.id)]}
                    </label>
                  ))}
              </div>
            </details>
            <div className="hr-fields">
              {(["before", "after", "hours"] as const).map((key) => (
                <label key={key}>
                  {key === "before"
                    ? "Nộp trước (ngày)"
                    : key === "after"
                      ? "Nộp bù tối đa (ngày)"
                      : "Hạn duyệt (giờ) *"}
                  <input
                    type="number"
                    min={key === "hours" ? 1 : 0}
                    required={key === "hours"}
                    disabled={locked}
                    placeholder="Không giới hạn"
                    value={rule[key] ?? ""}
                    onChange={(e) => set({ [key]: e.target.value ? +e.target.value : null })}
                  />
                </label>
              ))}
            </div>
            <small>Để trống hạn nộp để dùng quy định chung. Hạn báo trước của loại nghỉ vẫn được nhắc.</small>
          </section>
          <div className="hr-rules">
            <section>
              <h4>Nghỉ và làm từ xa</h4>
              <label>
                Xin nghỉ không lương khi còn phép
                <select
                  disabled={locked}
                  value={o.unpaid}
                  onChange={(e) => patch?.({ ...o, unpaid: e.target.value as RequestOptions["unpaid"] })}
                >
                  <option value="allow">Cho phép</option>
                  <option value="warn">Nhắc</option>
                  <option value="deny">Chặn</option>
                </select>
              </label>
              <label>
                Quy đổi ngày nghỉ
                <select
                  disabled={locked}
                  value={o.convert}
                  onChange={(e) => patch?.({ ...o, convert: e.target.value as RequestOptions["convert"] })}
                >
                  <option value="shift">Theo thời lượng ca</option>
                  <option value="eight">Chia cho 8 giờ</option>
                </select>
              </label>
              <small>Nghỉ 7 giờ trong ca 7 giờ · {o.convert === "shift" ? "1" : "0,875"} ngày</small>
              <label className="h-check">
                <input
                  type="checkbox"
                  checked={remote}
                  disabled={locked}
                  onChange={(e) => toggle?.(e.target.checked)}
                />
                Cho đăng ký làm từ xa
              </label>
              <label>
                Chu kỳ làm từ xa
                <select
                  value={o.period}
                  disabled={locked}
                  onChange={(e) => patch?.({ ...o, period: e.target.value as RequestOptions["period"] })}
                >
                  <option value="month">Tháng</option>
                  <option value="week">Tuần</option>
                </select>
              </label>
            </section>
            <section>
              <h4>Giới hạn theo nhân viên</h4>
              {(Object.keys(sizes) as (keyof typeof sizes)[]).map(field)}
              <small>Để trống là không giới hạn. Tính cả đơn chờ duyệt và đã duyệt.</small>
            </section>
          </div>
        </>
      )}
      {tab === 1 && (
        <>
          <p>Ngày, lý do, thời lượng và trường dùng để tính công được giữ cố định.</p>
          <div className="hr-part">
            <label>
              Lý do mặc định
              <input
                disabled={locked}
                value={rule.defaultReason}
                maxLength={360}
                onChange={(e) => set({ defaultReason: e.target.value })}
              />
            </label>
            <label>
              Lý do gợi ý · phân cách bằng dấu phẩy
              <input
                disabled={locked}
                key={kind}
                defaultValue={rule.reasons.join(", ")}
                onChange={(e) =>
                  set({
                    reasons: e.target.value
                      .split(",")
                      .map((v) => v.trim())
                      .filter(Boolean),
                  })
                }
              />
            </label>
            <label>
              Chứng từ
              <select
                disabled={locked}
                value={rule.proof}
                onChange={(e) => set({ proof: e.target.value as RequestRule["proof"] })}
              >
                <option value="auto">Theo loại đơn</option>
                <option value="show">Hiển thị</option>
                <option value="required">Bắt buộc</option>
              </select>
            </label>
          </div>
          {rule.fields.map((f, i) => {
            const change = (v: Partial<typeof f>) =>
              set({ fields: rule.fields.map((x, j) => (j === i ? { ...x, ...v } : x)) });
            return (
              <section className="hr-part" key={i}>
                <div className="hr-fields">
                  <label>
                    Tên trường {i + 1} *
                    <input
                      required
                      maxLength={90}
                      disabled={locked}
                      value={f.label}
                      onChange={(e) => change({ label: e.target.value })}
                    />
                  </label>
                  <label>
                    Giá trị mặc định
                    <input
                      disabled={locked}
                      value={f.initial}
                      onChange={(e) => change({ initial: e.target.value })}
                    />
                  </label>
                </div>
                <div className="h-wrap">
                  <label className="h-check">
                    <input
                      type="checkbox"
                      disabled={locked || f.required}
                      checked={f.visible}
                      onChange={(e) => change({ visible: e.target.checked })}
                    />
                    Hiển thị
                  </label>
                  <label className="h-check">
                    <input
                      type="checkbox"
                      disabled={locked || !f.visible}
                      checked={f.required}
                      onChange={(e) => change({ required: e.target.checked })}
                    />
                    Bắt buộc
                  </label>
                  {patch && (
                    <>
                      <button
                        type="button"
                        disabled={!i}
                        onClick={() => {
                          const a = [...rule.fields];
                          [a[i - 1], a[i]] = [a[i], a[i - 1]];
                          set({ fields: a });
                        }}
                      >
                        Đưa lên
                      </button>
                      <button
                        type="button"
                        onClick={() => set({ fields: rule.fields.filter((_, j) => j !== i) })}
                      >
                        Bỏ trường
                      </button>
                    </>
                  )}
                </div>
              </section>
            );
          })}
          {patch && (
            <button
              type="button"
              disabled={rule.fields.length >= 10}
              onClick={() =>
                set({ fields: [...rule.fields, { label: "", initial: "", visible: true, required: false }] })
              }
            >
              Thêm trường · {rule.fields.length}/10
            </button>
          )}
        </>
      )}
      {tab === 2 && (
        <>
          <section className="hr-part">
            <h4>Thử quy trình</h4>
            <div className="hr-fields">
              <label>
                Người nộp
                <select value={employee?.id ?? ""} onChange={(e) => setWho(e.target.value)}>
                  {picker(applicants)}
                </select>
              </label>
              <label>
                Ngày công
                <input
                  type="number"
                  value={days}
                  step="any"
                  min={0}
                  onChange={(e) => setDays(+e.target.value)}
                />
              </label>
              <label>
                Số tiền (đồng)
                <input type="number" value={amount} min="0" onChange={(e) => setAmount(+e.target.value)} />
              </label>
            </div>
            <div className="hp-result" aria-live="polite">
              {!employee
                ? "Đơn vị chưa có nhân viên"
                : !rule.enabled
                  ? "Đã tắt loại đơn"
                  : !flow.length
                    ? "Chưa có người duyệt hợp lệ"
                    : flow.map((s, i) => (
                        <div key={i}>
                          {i + 1}. {s.name} ·{" "}
                          {s.blocked
                            ? "Thiếu người duyệt, Nhân sự cần điều phối"
                            : staff.find((p) => p.id === s.person)?.name}{" "}
                          · {s.hours} giờ
                        </div>
                      ))}
            </div>
            <small>
              Các cấp bắt buộc được giữ nguyên. Có thể thêm bước khi đáp ứng đồng thời các điều kiện.
            </small>
          </section>
          {rule.steps.map((s, i) => (
            <section key={i} className="hr-part">
              <div className="hr-fields">
                <label>
                  Tên bước *
                  <input
                    required
                    maxLength={90}
                    value={s.name}
                    disabled={locked}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                </label>
                <label>
                  Người duyệt
                  <select
                    value={s.target}
                    disabled={locked}
                    onChange={(e) => update(i, { target: e.target.value as typeof s.target })}
                  >
                    {choices({
                      direct: "Quản lý trực tiếp",
                      unit: "Trưởng đơn vị",
                      role: "Vai trò",
                      person: "Người cụ thể",
                    })}
                  </select>
                </label>
                {s.target === "person" && (
                  <label>
                    Chọn người *
                    <select
                      required
                      value={s.person}
                      disabled={locked}
                      onChange={(e) => update(i, { person: e.target.value })}
                    >
                      <option value="">Chọn người</option>
                      {picker(staff.filter((p) => roleOf(p.id) !== "employee"))}
                    </select>
                  </label>
                )}
                {s.target === "role" && (
                  <label>
                    Vai trò duyệt
                    <select
                      value={s.role}
                      disabled={locked}
                      onChange={(e) => update(i, { role: e.target.value as Role })}
                    >
                      {choices(
                        Object.fromEntries(Object.entries(roles).filter(([role]) => role !== "employee")),
                      )}
                    </select>
                  </label>
                )}
                <label>
                  Vai trò nộp
                  <select
                    value={s.by}
                    disabled={locked}
                    onChange={(e) => update(i, { by: e.target.value as Role | "" })}
                  >
                    <option value="">Mọi vai trò</option>
                    {choices(roles)}
                  </select>
                </label>
                <label>
                  Từ số ngày
                  <input
                    type="number"
                    step="any"
                    min={0}
                    disabled={locked}
                    value={s.minDays ?? ""}
                    onChange={(e) => update(i, { minDays: e.target.value ? +e.target.value : null })}
                  />
                </label>
                <label>
                  Từ số tiền
                  <input
                    type="number"
                    min={0}
                    disabled={locked}
                    value={s.minAmount ?? ""}
                    onChange={(e) => update(i, { minAmount: e.target.value ? +e.target.value : null })}
                  />
                </label>
                <label>
                  Hạn (giờ) *
                  <input
                    type="number"
                    required
                    min={1}
                    value={s.hours}
                    disabled={locked}
                    onChange={(e) => update(i, { hours: +e.target.value })}
                  />
                </label>
                <label>
                  Quá hạn
                  <select
                    disabled={locked}
                    value={s.escalate ? "up" : "alert"}
                    onChange={(e) => update(i, { escalate: e.target.value === "up" })}
                  >
                    <option value="up">Chuyển cấp trên nếu hợp lệ</option>
                    <option value="alert">Nhắc</option>
                  </select>
                </label>
              </div>
              {patch && (
                <button type="button" onClick={() => set({ steps: rule.steps.filter((_, j) => j !== i) })}>
                  Bỏ bước bổ sung
                </button>
              )}
            </section>
          ))}
          {patch && (
            <button
              type="button"
              onClick={() =>
                set({
                  steps: [
                    ...rule.steps,
                    {
                      name: "Xác nhận bổ sung",
                      target: "role",
                      role: "hr",
                      person: "",
                      hours: rule.hours,
                      minDays: null,
                      minAmount: null,
                      by: "",
                      escalate: true,
                    },
                  ],
                })
              }
            >
              Thêm bước duyệt
            </button>
          )}
        </>
      )}
    </div>
  );
}
