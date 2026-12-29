import { useState } from "react";
import { useSales } from "../useSales";
import { Combo } from "../../../shared/ui/Combo";
import { phoneKey } from "../../../shared/data/logic/twins";
import { binDays, followers, whyKept } from "../../../shared/data/logic/bin";
import { Dialog, Field, read } from "../SalesUI";
import { Handover } from "../SalesChecks";
import { reps } from "../../../lib/crm/presentation";
import type { Row } from "../../../lib/crm/sales-model";
import { ensure } from "../../../lib/crm/sales-calc";
import { handoffTargets } from "../../../lib/crm/sales-after";
import { searchKey } from "../../../lib/crm/customer-demo";

export function Handoff({ row, close }: { row: Row; close: () => void }) {
  const m = useSales();
  // A customer moves with all open work; only a single deal leaves a choice.
  const whole = row.kind === "customer",
    choices = whole
      ? []
      : [
          ["activities", "Hoạt động chưa xong"],
          ["quotes", "Báo giá nháp"],
        ];
  const [include, pick] = useState<string[]>([]);
  return (
    <Dialog
      title={"Bàn giao " + row.id}
      save="Bàn giao"
      onClose={close}
      onSave={(f) => {
        if (
          m.run(
            {
              id: row.id,
              action: "handoff",
              rep: read(f, "rep"),
              reason: read(f, "reason"),
              include,
            },
            "Đã bàn giao " + row.id,
          )
        )
          close();
      }}
    >
      <p>Đang phụ trách: {row.rep || "Chưa giao"}</p>
      <Field
        name="rep"
        label="Người nhận"
        options={whole && m.teamOptions
          ? m.teamOptions.filter(([id]) => id !== row.assignedSaleId)
          : reps.filter((n) => n !== row.rep)}
        required
      />
      <Field name="reason" label="Lý do" required />
      {choices.map(([key, label]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={include.includes(key)}
            onChange={(e) =>
              pick(
                e.target.checked
                  ? [...include, key]
                  : include.filter((k) => k !== key),
              )
            }
          />
          {label} ({handoffTargets(m.db, row, [key]).length})
        </label>
      ))}
      {whole ? (
        <Handover row={row} />
      ) : (
        <p role="status">
          Sẽ chuyển 1 hồ sơ chính và {handoffTargets(m.db, row, include).length}{" "}
          hồ sơ kèm theo. Đơn hàng giữ nguyên người phụ trách.
        </p>
      )}
    </Dialog>
  );
}

const mergeFields: [keyof Row, string][] = [
  ["name", "Tên"],
  ["group", "Nhóm"],
  ["phone", "Điện thoại"],
  ["phone2", "Điện thoại khác"],
  ["zalo", "Zalo"],
  ["website", "Website"],
  ["email", "Email"],
  ["city", "Tỉnh/thành"],
  ["address", "Địa chỉ hóa đơn"],
  ["shipping", "Địa chỉ giao hàng"],
  ["taxId", "Mã số thuế"],
  ["shortName", "Tên viết tắt"],
  ["legal", "Loại hình"],
  ["industry", "Ngành nghề"],
  ["scale", "Quy mô doanh thu"],
  ["terms", "Điều khoản thanh toán"],
  ["source", "Nguồn"],
  ["credit", "Hạn mức nợ"],
  ["days", "Số ngày nợ"],
];
const same = (a: Row, b: Row) =>
  (!!phoneKey(a.phone) && phoneKey(a.phone) === phoneKey(b.phone)) ||
  (!!a.email && a.email.toLowerCase() === b.email?.toLowerCase()) ||
  searchKey(a.name) === searchKey(b.name);

// The open record stays; the chosen duplicate is merged into it.
export function Merge({ row, close }: { row: Row; close: () => void }) {
  const m = useSales();
  const others = m
    .rows("customer")
    .filter((c) => c.id !== row.id && c.active && !c.mergedInto)
    .sort((a, b) => Number(same(row, b)) - Number(same(row, a)));
  const [id, pick] = useState(others.find((c) => same(row, c))?.id ?? ""),
    [taken, take] = useState<string[]>([]);
  const other = m.db[id];
  const moved = (kind: "order" | "quote" | "deal" | "activity" | "contact") =>
    m.rows(kind).filter((x) => x.customer === id).length;
  return (
    <Dialog
      wide
      title={"Kiểm tra trùng và gộp vào " + row.id}
      save="Gộp khách"
      onClose={close}
      onSave={() => {
        ensure(other, "Chọn hồ sơ trùng.");
        const data: Partial<Row> = { customer: row.id };
        for (const key of taken)
          Object.assign(data, { [key]: Reflect.get(other, key) });
        if (m.run({ id, action: "merge", data }, "Đã gộp " + id)) close();
      }}
    >
      <Combo
        label="Hồ sơ trùng"
        value={id}
        required
        onPick={(v) => {
          pick(v);
          take([]);
        }}
        options={others.map(
          (c) =>
            [
              c.id,
              (same(row, c) ? "Có thể trùng · " : "") +
                [c.name, c.id, c.phone, c.taxId].filter(Boolean).join(" · "),
            ] as const,
        )}
      />
      {!others.some((c) => same(row, c)) && (
        <p>Không thấy hồ sơ trùng tên, điện thoại hoặc email.</p>
      )}
      {other && (
        <>
          {mergeFields.map(([key, label]) => (
            <fieldset key={key} className="sx-fields">
              <legend>{label}</legend>
              {[row, other].map((source, i) => (
                <label key={source.id}>
                  <span>
                    <input
                      type="radio"
                      name={"merge-" + key}
                      checked={taken.includes(key) === !!i}
                      disabled={!!i && Reflect.get(other, key) === undefined}
                      onChange={() =>
                        take(
                          i ? [...taken, key] : taken.filter((k) => k !== key),
                        )
                      }
                    />{" "}
                    {source.id}: {String(Reflect.get(source, key) ?? "—")}
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
          <p className="gold" role="status">
            Giao dịch đọc chung sau khi gộp: {moved("order")} đơn,{" "}
            {moved("quote")} báo giá, {moved("deal")} cơ hội,{" "}
            {moved("activity")} hoạt động, {moved("contact")} liên hệ. Tổng tiền
            không đổi. Không tách lại được sau khi gộp.
          </p>
        </>
      )}
    </Dialog>
  );
}

// Nothing leaves for good here: the bin keeps it for thirty days.
export function Trash({ row, close }: { row: Row; close: () => void }) {
  const m = useSales();
  const why = whyKept(m.db, row),
    along = why ? [] : followers(m.db, row);
  return (
    <Dialog
      title={"Đưa " + row.id + " vào Thùng rác"}
      save="Đưa vào Thùng rác"
      onClose={close}
      onSave={
        why
          ? undefined
          : () => {
              if (
                m.run(
                  { id: row.id, action: "trash" },
                  "Đã đưa " + row.id + " vào Thùng rác. Khôi phục ở Thiết lập.",
                )
              )
                m.close();
            }
      }
    >
      {why ? (
        <>
          <p className="gold" role="status">
            {why}
          </p>
          <p>Hồ sơ đã có chứng từ luôn được giữ để đối chiếu.</p>
        </>
      ) : (
        <p>
          {row.name} sẽ rời danh sách, tìm kiếm và báo cáo. Giữ {binDays} ngày,
          trong thời gian đó khôi phục được.
          {along.length > 0 &&
            " Đi cùng " + along.length + " liên hệ, ghi chú của hồ sơ này."}
        </p>
      )}
    </Dialog>
  );
}
