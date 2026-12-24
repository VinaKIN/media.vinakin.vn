import { useState } from "react";
import { menu, type ModuleSlug } from "../../config/business-menu.config";
import { confirmed } from "../../lib/crm/sales-calc";
import { Dialog } from "./SalesUI";
import { useSales } from "./useSales";
import { Workbook } from "../../modules/excel/Excel";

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
    [id, set] = useState("");
  if (op === "action-import") return <Workbook slug="action-import" close={m.close} />;
  const choose = op === "action-from-customer";
  if (!choose && op !== "action-create") return null;
  const types = choose
    ? fromCustomer
    : [...forms, ...(m.leader ? management : [])];
  const customer = m.db[id];
  const canOrder =
    !choose || m.rows("order").some((o) => o.customer === id && confirmed(o));
  return (
    <Dialog
      title={choose ? "Chọn khách hàng" : "Chọn loại hồ sơ"}
    >
      {choose && (
        <label>
          Khách hàng
          <select
            value={id}
            name="customer"
            onChange={(e) => set(e.target.value)}
          >
            <option value="">Chọn khách hàng</option>
            {m
              .rows("customer")
              .filter((x) => x.active)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.id}
                </option>
              ))}
          </select>
        </label>
      )}
      {(!choose || customer?.active) && (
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
