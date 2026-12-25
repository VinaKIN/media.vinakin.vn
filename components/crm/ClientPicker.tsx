import { useMemo, useState } from "react";
import { Combo } from "../../shared/ui/Combo";
import { type Row } from "../../lib/crm/sales-model";
import { buyers } from "../../lib/crm/sales-model";
import { parseCustomer } from "../../lib/crm/customer-demo";
import { hiddenTwin } from "../../shared/data/logic/twins";
import { FormError } from "../../shared/ui/form";
import { TwinNote } from "../../shared/record/RecordFields";
import { sameWord } from "../../modules/settings/public";
import { Dialog, Field, ListField, read } from "./SalesUI";
import { useSales } from "./useSales";

// Finds a customer by name, code, phone or tax number, or adds one on the
// spot without losing the form around it.
export function ClientPicker({
  value,
  onPick,
  only,
  name,
  label = "Khách hàng",
  required = false,
  disabled = false,
  add = true,
}: {
  value: string;
  onPick: (id: string) => void;
  only?: (r: Row) => boolean;
  name?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  add?: boolean;
}) {
  const m = useSales(),
    [adding, start] = useState<string>();
  const rows = m.rows("customer").filter((r) => r.active);
  const list = only ? rows.filter(only) : rows;
  const stamp = list.map((r) => r.id + r.name + r.phone + r.taxId).join("|");
  const options = useMemo(
    () =>
      list.map(
        (r) =>
          [
            r.id,
            [r.name, r.id, r.phone, r.taxId].filter(Boolean).join(" · "),
          ] as const,
      ),
    // The stamp changes exactly when one of the rows shown does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stamp],
  );
  return (
    <>
      <Combo
        name={name}
        label={label}
        value={value}
        options={options}
        required={required}
        disabled={disabled}
        onPick={onPick}
        action={
          add && !disabled
            ? { label: "Thêm khách mới", run: (typed) => start(typed) }
            : undefined
        }
      />
      {adding !== undefined && (
        <Dialog
          title="Thêm nhanh khách hàng"
          save="Lưu và chọn"
          onClose={() => start(undefined)}
          onSave={(f) => {
            const ok = parseCustomer({
              name: read(f, "quickName"),
              phone: read(f, "quickPhone"),
              type: read(f, "quickGroup"),
              city: read(f, "quickCity"),
              rep: "Hoàng Anh",
            });
            if (!ok.success) {
              const [first] = ok.error.issues;
              throw new FormError({
                [first.path[0] === "phone" ? "quickPhone" : "quickName"]:
                  first.message,
              });
            }
            const entry = ok.data;
            const [twin] = m.twinsFor("customer", { phone: entry.phone }),
              alike = rows.find((r) => sameWord(r.name, entry.name)),
              known = twin?.row ?? alike;
            if (twin && !twin.row)
              throw new FormError({ quickPhone: hiddenTwin });
            if (known)
              throw new FormError({
                [twin ? "quickPhone" : "quickName"]:
                  "Đã có " +
                  known.id +
                  " · " +
                  known.name +
                  ". Hãy chọn hồ sơ đó.",
              });
            const code = m.addCustomers([entry], {}, { inside: true });
            if (code) {
              start(undefined);
              onPick(code);
            }
          }}
        >
          <div className="sx-fields">
            <Field
              name="quickName"
              label="Tên khách hàng"
              value={/^\d/.test(adding) ? "" : adding}
              required
            />
            <Field
              name="quickPhone"
              label="Số điện thoại"
              type="tel"
              value={/^[\d +().-]{8,}$/.test(adding) ? adding : ""}
              check={(v) => (
                <TwinNote kind="customer" field="phone" value={v} />
              )}
            />
            <Field
              name="quickGroup"
              label="Nhóm khách"
              options={buyers}
              value="Đại lý"
            />
            <ListField name="quickCity" label="Tỉnh/thành" list="city" />
          </div>
          <p>Thông tin khác bổ sung sau trong hồ sơ khách.</p>
        </Dialog>
      )}
    </>
  );
}
