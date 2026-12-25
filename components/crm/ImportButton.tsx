import { useSales } from "./useSales";
import type { ImportKind } from "../../shared/data/logic/import-plan";
export function ImportButton({ kind }: { kind: ImportKind }) {
  const m = useSales();
  return (
    <button
      type="button"
      title="Dán từ Excel hoặc chọn tệp .xlsx, .csv"
      onClick={() => m.set({ op: "import", what: kind, view: "" })}
    >
      Nhập từ Excel
    </button>
  );
}
