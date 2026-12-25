import { useState } from "react";
import { menu, type ModuleSlug } from "../../config/business-menu.config";
import { confirmed } from "../../lib/crm/sales-calc";
import { Dialog } from "./SalesUI";
import { useSales } from "./useSales";
import { ClientPicker } from "./ClientPicker";
import {
  importKinds,
  leaderOnly,
  type ImportKind,
} from "../../shared/data/logic/import-plan";
import { Workbook } from "../../modules/excel/Excel";
import { ImportRuns } from "../../modules/settings/pages/Data";

const forms: ModuleSlug[] = [
  "crm-customers",
  "crm-contacts",
  "crm-deals",
  "crm-quotes",
  "crm-orders",
  "crm-activities",
];
const management: ModuleSlug[] = [
  "crm-products",
  "crm-product-categories",
  "crm-pricing-policy",
];
const fromCustomer: ModuleSlug[] = ["crm-deals", "crm-quotes", "crm-orders"];

export function SalesChooser() {
  const m = useSales(),
    op = m.params.op,
    [id, set] = useState(""),
    [linked, link] = useState(false),
    [looking, look] = useState(false);
  const paste = op === "action-import",
    choose = op === "action-from-customer";
  if (!paste && !choose && op !== "action-create") return null;
  if (paste && linked) return <Workbook slug="action-import" close={m.close} />;
  const types = choose
    ? fromCustomer
    : paste
      ? []
      : [...forms, ...(m.leader ? management : [])];
  const customer = m.db[id];
  const canOrder =
    !choose || m.rows("order").some((o) => o.customer === id && confirmed(o));
  return (
    <Dialog
      title={
        choose
          ? "Chọn khách hàng"
          : paste
            ? "Chọn loại nhập từ Excel"
            : "Chọn loại hồ sơ"
      }
    >
      {choose && <ClientPicker value={id} onPick={set} />}
      {paste && (
        <div className="sx-stack">
          {(Object.keys(importKinds) as ImportKind[])
            .filter((k) => m.leader || !leaderOnly.includes(k))
            .map((k) => (
              <a
                className="sx-link"
                key={k}
                href={m.href("crm-all", { op: "import", what: k })}
              >
                {importKinds[k]}
              </a>
            ))}
          <button type="button" onClick={() => link(true)}>
            Nhiều trang tính liên kết theo mã
          </button>
          <button type="button" onClick={() => look(!looking)}>
            Lịch sử nhập
          </button>
          {looking && <ImportRuns />}
          <p>
            Các loại ở trên có lịch sử và hoàn tác. Nhập nhiều trang tính chưa
            hoàn tác được.
          </p>
        </div>
      )}
      {!paste && (!choose || customer?.active) && (
        <div className="sx-stack">
          {menu
            .filter((t) => types.includes(t.slug))
            .map((t) =>
              t.slug === "crm-orders" && !canOrder ? (
                <p key={t.slug}>
                  Đơn trực tiếp dành cho khách đã mua. Với khách mới, hãy lập
                  báo giá trước.
                </p>
              ) : (
                <a
                  className="sx-link"
                  key={t.slug}
                  href={m.href(t.slug, { view: "new", from: choose ? id : "" })}
                >
                  {t.label}
                </a>
              ),
            )}
        </div>
      )}
    </Dialog>
  );
}
