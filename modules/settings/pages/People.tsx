import { useMemo, useState } from "react";
import { useSales } from "../../../components/crm/useSales";
import { useLayout } from "../../../components/crm/useLayout";
import { useSetting, useTheme } from "../../../components/crm/Appearance";
import { titles } from "../../../lib/group/model";
import { reps } from "../../../lib/crm/presentation";
import { cash, ensure, num } from "../../../lib/crm/sales-calc";
import {
  daysAhead,
  early,
  noticeGroups,
  notices,
  type NoticeGroup,
} from "../../../lib/crm/notices";
import { handoffAll, workOf } from "../logic/handoff";
import { powerNote, powerTable, staff } from "../logic/powers";
import { Dialog, FactsList, Field, read, SettingHead } from "./kit";

export function Roles() {
  const m = useSales(),
    rows = useMemo(() => powerTable(m.base, m.now), [m.base, m.now]);
  return (
    <>
      <SettingHead used={[["Mọi phân hệ", "crm-all"]]} />
      <p>{powerNote}</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Việc</th>
              {staff.map((r) => (
                <th key={r}>{titles[r]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                {staff.map((k) => (
                  <td key={k}>{r.cells[k]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Bảng chỉ xem, lấy bằng cách chạy thử từng thao tác với từng vai trò trên
        dữ liệu mẫu. Tạo người dùng và đổi quyền cần đăng nhập thật, mở ở giai
        đoạn 1.
      </p>
    </>
  );
}

export function HandoffPage() {
  const m = useSales(),
    [from, leave] = useState(""),
    [to, take] = useState(""),
    [asking, ask] = useState(false);
  const who = (rep: string): [string, string][] => {
    const w = workOf(m.db, rep);
    return [
      ["Khách hàng", num(w.clients.length)],
      ["Tiềm năng", num(w.leads.length)],
      ["Cơ hội đang mở", num(w.deals.length)],
      ["Việc chưa xong", num(w.tasks.length)],
      ["Báo giá nháp, trả lại", num(w.quotes.length)],
      ["Đơn nháp, trả lại", num(w.drafts.length)],
      ["Còn phải thu", cash(w.debt)],
    ];
  };
  const empty =
    !!from && !handoffAll(m.db, from, to || reps[0], "Bàn giao").length;
  return (
    <>
      <SettingHead
        used={[
          ["Khách hàng", "crm-customers"],
          ["Cơ hội", "crm-deals"],
          ["Hoạt động", "crm-activities"],
        ]}
      />
      <p>
        Chuyển hết việc của một người sang người khác. Đơn đã xác nhận giữ người
        được tính doanh số.
      </p>
      <div className="sx-fields">
        <label>
          Người bàn giao
          <select value={from} onChange={(e) => leave(e.target.value)}>
            <option value="">Chọn</option>
            {reps.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Người nhận
          <select value={to} onChange={(e) => take(e.target.value)}>
            <option value="">Chọn</option>
            {reps
              .filter((r) => r !== from)
              .map((r) => (
                <option key={r}>{r}</option>
              ))}
          </select>
        </label>
      </div>
      {from && (
        <>
          <h3>{from} đang giữ</h3>
          <FactsList items={who(from)} />
        </>
      )}
      <button
        type="button"
        className="customer-button primary"
        disabled={!from || !to || from === to || empty}
        onClick={() => ask(true)}
      >
        Bàn giao toàn bộ
      </button>
      {empty && <p>{from} không còn hồ sơ nào để bàn giao.</p>}
      {asking && (
        <Dialog
          title={"Bàn giao từ " + from + " sang " + to}
          save="Chuyển"
          onClose={() => ask(false)}
          onSave={(f) => {
            const reason = read(f, "reason");
            ensure(reason, "Cần nhập lý do.");
            if (
              m.run(
                handoffAll(m.db, from, to, reason),
                "Đã bàn giao từ " + from + " sang " + to + ".",
              )
            ) {
              ask(false);
              leave("");
              take("");
            }
          }}
        >
          <FactsList items={who(from)} />
          <Field name="reason" label="Lý do" required />
          <p>Mỗi hồ sơ có một dòng trong Nhật ký thay đổi.</p>
        </Dialog>
      )}
    </>
  );
}

export function Reminders() {
  const m = useSales(),
    { layout, change } = useLayout(),
    remind = layout.remind;
  const counts = useMemo(() => {
    const found = new Map<string, number>();
    for (const x of notices(m.db, m.role, m.today, m.now, {
      ...remind,
      off: [],
    }))
      found.set(x.group, (found.get(x.group) ?? 0) + 1);
    return found;
  }, [m.db, m.role, m.today, m.now, remind]);
  const toggle = (group: string) =>
    change((now) => ({
      remind: {
        ...now.remind,
        off: now.remind.off.includes(group)
          ? now.remind.off.filter((x) => x !== group)
          : [...now.remind.off, group],
      },
    }));
  const wait = (group: NoticeGroup, days: number) =>
    change((now) => ({
      remind: {
        ...now.remind,
        ahead: {
          ...now.remind.ahead,
          [group]: Math.min(60, Math.max(0, Math.round(days) || 0)),
        },
      },
    }));
  return (
    <>
      <p>
        Chọn nhóm hiện trong chuông của {titles[m.role]} trên trình duyệt này.
        Vai trò khác giữ lựa chọn riêng.
      </p>
      <div className="st-list">
        {noticeGroups.map((group) => (
          <div key={group}>
            <label className="st-toggle">
              <input
                type="checkbox"
                checked={!remind.off.includes(group)}
                onChange={() => toggle(group)}
              />
              <b>{group}</b>
            </label>
            <small>{counts.get(group) ?? 0} mục lúc này</small>
            {early[group] !== undefined && (
              <label className="st-days">
                Nhắc trước
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={1}
                  value={daysAhead(m.db, group, remind)}
                  onChange={(e) => wait(group, Number(e.target.value))}
                />
                ngày
              </label>
            )}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => change(() => ({ remind: { off: [], ahead: {} } }))}
      >
        Về mặc định
      </button>
    </>
  );
}
export function Look() {
  const [light, theme] = useTheme(),
    [mini, collapse] = useSetting("vk.crm.mini", "1", "0");
  const pick = (
    label: string,
    names: [string, string],
    second: boolean,
    swap: () => void,
  ) => (
    <fieldset className="sx-line">
      <legend>{label}</legend>
      {names.map((name, i) => (
        <label key={name}>
          <span>
            <input
              type="radio"
              name={label}
              checked={second === !!i}
              onChange={swap}
            />{" "}
            {name}
          </span>
        </label>
      ))}
    </fieldset>
  );
  return (
    <>
      <p>Áp dụng cho trình duyệt này.</p>
      {pick("Màu nền", ["Tối", "Sáng"], light, theme)}
      {pick("Menu bên trái", ["Đầy đủ", "Thu gọn"], mini, collapse)}
    </>
  );
}
