import { useMemo } from "react";
import { Combo } from "../../shared/ui/Combo";
import { type Row } from "../../lib/crm/sales-model";
import { useSales } from "./useSales";

// Finds one code by name, code, colour or keyword.
export function GoodsPicker({
  value,
  onPick,
  only,
  name,
  label = "Mã hàng",
  required = false,
  disabled = false,
  clears = false,
}: {
  value?: string;
  onPick: (id: string) => void;
  only?: (r: Row) => boolean;
  name?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  clears?: boolean;
}) {
  const m = useSales();
  const rows = m.rows("product").filter((r) => !only || only(r)),
    stamp = rows.map((r) => r.id + r.name + r.color).join("|");
  const options = useMemo(
    () =>
      rows.map(
        (r) =>
          [r.id, [r.id, r.name, r.color].filter(Boolean).join(" · ")] as const,
      ),
    // The stamp changes exactly when one of the rows shown does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stamp],
  );
  return (
    <Combo
      name={name}
      label={label}
      value={value}
      options={options}
      required={required}
      disabled={disabled}
      clears={clears}
      onPick={onPick}
    />
  );
}
