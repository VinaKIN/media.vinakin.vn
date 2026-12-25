import { Dialog } from "./SalesUI";
import { useSales } from "./useSales";
import { Paper } from "./Paper";
import { type Row } from "../../lib/crm/sales-model";
import { printNames, type PrintKind } from "../../modules/settings/public";

function PrintDialog({
  row,
  title,
  papers,
}: {
  row: Row;
  title: string;
  // The first one has no name in the address.
  papers: [string, PrintKind, string?][];
}) {
  const m = useSales(),
    [, kind] = papers.find(([key]) => key === m.params.template) ?? papers[0];
  return (
    <Dialog
      wide
      title={title}
      onClose={() => m.set({ op: "", template: "" })}
      bar={
        <button type="button" onClick={() => window.print()}>
          In A4
        </button>
      }
    >
      <div className="sx-tabs" role="group" aria-label="Mẫu in">
        {papers.map(([key, k, name]) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === kind}
            onClick={() => m.set({ template: key }, true)}
          >
            {name ?? printNames[k]}
          </button>
        ))}
      </div>
      <Paper row={row} kind={kind} />
    </Dialog>
  );
}
export const PrintOrder = ({ row }: { row: Row }) => (
  <PrintDialog
    row={row}
    title={"In " + row.id}
    papers={[
      ["confirm", "orderConfirm"],
      ["delivery", "delivery"],
      ["payment", "payment"],
    ]}
  />
);
export const PrintQuote = ({ row }: { row: Row }) => (
  <PrintDialog
    row={row}
    title={"In báo giá " + row.id}
    papers={[
      ["", "quoteShort", "Rút gọn"],
      ["full", "quoteFull", "Đầy đủ"],
    ]}
  />
);
