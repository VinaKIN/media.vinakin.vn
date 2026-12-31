import { useEffect, useRef, useState } from "react";
import { Wizard } from "./imports/Import";
import {
  type Lead as Contact,
  fields,
  inspectRows,
  guess,
  categories,
  crmReady,
} from "./imports/logic";
import { Drawer } from "./Leads";
import { products, channels } from "./logic";

import { PlaceFields } from "./Controls";
import { empty, type Place } from "../operations";
type Props = {
  extraSources?: string[];
  existing: Contact[];
  finish: (l: Contact[], crm: boolean, place?: Place) => Promise<void>;
  exit: () => void;
};
export function Upload({ existing, finish, exit }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const modal = root.current?.querySelector("dialog");
    modal?.showModal();
    return () => modal?.close();
  }, []);
  return (
    <div ref={root}>
      <Wizard existing={existing} onFinish={finish} exit={exit} />
    </div>
  );
}
export function Create({ existing, finish, exit, extraSources = [] }: Props) {
  const [data, set] = useState<Record<string, string>>({ source: "Website" });
  const header = fields.map((f) => f[1]);
  const row = fields.map((f) => data[f[0]] || "");
  const [entry] = inspectRows(
    [header, row],
    guess(header),
    new Map(),
    existing,
  );
  const [queue, flag] = useState(true);
  const [place, change] = useState(empty);
  const [show, review] = useState(false);
  const ready = crmReady(entry);
  const close = () => {
    const dirty = Object.entries(data).some(([k,v]) => k === "source" ? v !== "Website" : !!v.trim()) ||
      !!(place.project || place.region || place.ward) || !queue;
    if (!dirty || window.confirm("Bỏ thông tin đang nhập? Chọn Hủy để tiếp tục soạn.")) exit();
  };
  return (
    <Drawer title="Tạo Lead mới" close={close}>
      <p className="notice">
        Dùng dữ liệu giả. Cần loại hàng quan tâm và ít nhất một địa chỉ email
        hoặc số điện thoại.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!entry.issues.length && entry.brand)
            void finish([entry], queue && ready, place);
          else review(true);
        }}
      >
        {Object.entries({
          name: "Họ tên",
          company: "Công ty",
          email: "Email",
          phone: "Số điện thoại",
        }).map(([k, t]) => (
          <label className="field" key={k}>
            {t}
            <input
              maxLength={140}
              value={data[k] || ""}
              onChange={(e) => set({ ...data, [k]: e.target.value })}
            />
          </label>
        ))}
        {Object.entries({
          brand: products,
          interest: categories,
          source: [...new Set([...channels, ...extraSources])],
        }).map(([k, v]) => (
          <label className="field" key={k}>
            {k === "brand"
              ? "Thương hiệu"
              : k === "interest"
                ? "Loại hàng quan tâm"
                : "Nguồn"}{" "}
            *
            <select
              value={data[k] || ""}
              onChange={(e) => set({ ...data, [k]: e.target.value })}
            >
              <option value="">Chọn…</option>
              {v.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        ))}
        <PlaceFields place={place} onChange={change} />
        <label className="flex">
          <input
            type="checkbox"
            disabled={!ready}
            checked={ready && queue}
            onChange={(e) => flag(e.target.checked)}
          />
          Bàn giao ngay nếu xác định được Sale
        </label>
        {(show || data.email || data.phone) && entry.issues.length > 0 && (
          <p className="warning" role="alert">
            {entry.issues.join(" · ")}
            {entry.duplicate && " · Tìm theo email hoặc số điện thoại trong danh sách Lead. Mở hồ sơ đã có và chọn Thêm nhu cầu nếu khách cần sản phẩm khác."}
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn" onClick={close}>
            Hủy
          </button>
          <button
            className="btn primary"
            disabled={!!entry.issues.length || !entry.brand || !entry.source}
          >
            Lưu Lead
          </button>
        </div>
      </form>
    </Drawer>
  );
}
