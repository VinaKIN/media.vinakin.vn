import { useState } from "react";
import { ArrowUpRight, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import { type Row } from "../../../lib/crm/sales-model";
import type { Context } from "../Center";
import {
  relations,
  usage,
  alertStock,
  emptySpec,
  saveSpec,
  type Spec,
} from "../logic/directory";
import { Listing } from "./CatalogTable";
import { Editor, Changes } from "./Editor";
import { active, type Registry } from "../logic/registry";
const num = (n?: number) => (n === undefined ? "" : n.toLocaleString("vi-VN"));
const measures = [
  ["hn", "Hà Nội"],
  ["hcm", "TP.HCM"],
] as const;
const lim = (x: Spec["hn"]) =>
  x.min || x.max ? (x.min || "—") + " / " + (x.max || "—") : "Chưa cấu hình";
export function SourceList({
  ctx,
  customers,
  reg,
}: {
  ctx: Context;
  customers: boolean;
  reg: Registry;
}) {
  const m = useSales(),
    [id, show] = useState(""),
    leader = ctx.actor === "director" || ctx.actor === "manager";
  const title = customers ? "Khách hàng" : "Vật tư hàng hóa",
    slug = customers ? "crm-customers" : "crm-products",
    kind = customers ? "customer" : "product";
  const path = m.portable ? "business.html" : "";
  const docs = relations(
    customers
      ? [
          ...m.rows("deal"),
          ...m.rows("order"),
          ...m.rows("quote"),
          ...m.rows("invoice"),
        ]
      : [
          ...m.rows("order"),
          ...m.rows("movement"),
          ...m.rows("stockout"),
          ...m.rows("purchase"),
        ],
  );
  const items = m.rows(kind).filter((v) => !v.mergedInto);
  const product = items.find((v) => v.id === id);
  const groups = new Map<string, string[]>();
  if (ctx.actor === "director")
    for (const r of active(
      reg.rows,
      customers ? "customerGroup" : "materialGroup",
    ))
      for (const key of r.links ?? [])
        groups.set(key, [...(groups.get(key) ?? []), r.name]);
  const latest = new Map<string, Spec>();
  if (leader)
    for (const h of ctx.book.stockSpecs ?? [])
      if (!latest.has(h.value.sku)) latest.set(h.value.sku, h.value);
  const fields = customers
    ? [
        "Khách hàng",
        "Nhóm",
        "Khu vực",
        "Phụ trách",
        "Sử dụng",
        "Phát sinh",
        "Địa chỉ",
        "Mã số thuế",
        "Điện thoại",
        "Số hồ sơ",
      ]
    : [
        "Tên hàng",
        "Tính chất",
        "Đơn vị tính",
        "Thương hiệu",
        "Sử dụng",
        "Phát sinh",
        "Nhóm hàng",
        "Nguồn gốc",
        "Bảo hành",
        "Màu",
        "Quy cách",
        "Dài (mm)",
        "Mô tả",
        "Tối thiểu toàn công ty",
        ...(leader
          ? [
              "Hệ cửa",
              "Độ dày (mm)",
              "HN · tối thiểu / tối đa",
              "HCM · tối thiểu / tối đa",
              "Cảnh báo HN",
              "Cảnh báo HCM",
            ]
          : []),
      ];
  if (ctx.actor === "director") fields.push("Nhóm liên kết");
  const shown = customers ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 4, 5, 8, 10];
  return (
    <>
      <Listing
        ctx={ctx}
        title={title}
        cols={fields}
        filters={
          customers ? [1, 2, 4, 5] : [1, 4, 5, ...(leader ? [18, 19] : [])]
        }
        hidden={fields.map((_, i) => i).filter((i) => !shown.includes(i))}
        description={
          customers
            ? "Mở mã để cập nhật tại CRM. Phát sinh gồm cơ hội, báo giá, đơn và hóa đơn trong phạm vi xem."
            : "Chọn mã để sửa hàng tại CRM. Quy cách bổ sung và ngưỡng cảnh báo riêng từng kho lưu tại Thiết lập."
        }
        tools={
          <>
            {(customers || leader) && (
              <a
                className="dc-button"
                href={path + m.href(slug, { op: "import", what: kind })}
              >
                <FileSpreadsheet size={16} />
                Nhập Excel
              </a>
            )}
            <a className="sc-primary" href={path + m.href(slug, {})}>
              Mở CRM <ArrowUpRight size={15} />
            </a>
          </>
        }
        lines={items.map((v) => {
          const count = docs.get(v.id)?.size ?? 0,
            state = v.active ? "Đang dùng" : "Ngừng dùng",
            spec = latest.get(v.id) ?? emptySpec(v.id);
          const isGoods = v.nature === "Hàng hóa";
          const cells = customers
            ? [
                v.name,
                v.group || "",
                v.city || "",
                v.rep,
                state,
                usage(count),
                v.address || "",
                v.taxId || "",
                v.phone || "",
                String(count),
              ]
            : [
                v.name,
                v.nature || "",
                v.unit || "",
                v.brand || "",
                state,
                usage(count),
                m.db[v.parent || ""]?.name || v.group || v.parent || "",
                v.origin || "",
                v.warranty === undefined ? "" : v.warranty + " tháng",
                v.color || "",
                v.spec || "",
                num(v.length),
                v.description || "",
                num(v.minStock),
                ...(leader
                  ? [
                      spec.system,
                      spec.thickness,
                      ...measures.map(([k]) => (isGoods ? lim(spec[k]) : "")),
                      ...measures.map(([k, site]) =>
                        isGoods
                          ? alertStock(m.stock(v.id, site).available, spec[k])
                          : "",
                      ),
                    ]
                  : []),
              ];
          if (ctx.actor === "director")
            cells.push(groups.get(v.id)?.join(", ") ?? "");
          return {
            id: v.id,
            href: path + m.href(slug, { view: v.id }),
            cells,
            extra:
              !customers && leader && isGoods ? (
                <button onClick={() => show(v.id)}>
                  <SlidersHorizontal size={15} />
                  Ngưỡng kho
                </button>
              ) : null,
          };
        })}
      />
      {id && product && (
        <Threshold ctx={ctx} product={product} close={() => show("")} />
      )}
    </>
  );
}
function Threshold({
  ctx,
  product: r,
  close,
}: {
  ctx: Context;
  product: Row;
  close: () => void;
}) {
  const m = useSales(),
    history = ctx.book.stockSpecs ?? [],
    entries = history.filter((v) => v.value.sku === r.id);
  const [old] = useState(entries[0]?.value ?? emptySpec(r.id)),
    [draft, set] = useState(old),
    [err, warn] = useState(""),
    [review, see] = useState(false);
  const admin = ctx.actor === "director",
    dirty = JSON.stringify(old) !== JSON.stringify(draft);
  const pairs: [string, string, string][] = [
    ["Hệ cửa", old.system, draft.system],
    ["Độ dày (mm)", old.thickness, draft.thickness],
    ...measures.map(([k, site]): [string, string, string] => [
      site + " · tối thiểu / tối đa",
      lim(old[k]),
      lim(draft[k]),
    ]),
  ];
  const save = () => {
    try {
      if (
        JSON.stringify(entries[0]?.value ?? emptySpec(r.id)) !==
        JSON.stringify(old)
      )
        throw Error("Cấu hình vừa đổi. Mở lại để đối chiếu.");
      const next = saveSpec(
        history,
        ctx.actor,
        r,
        draft,
        new Date().toISOString(),
      );
      if (!review) {
        warn("");
        see(true);
        return;
      }
      ctx.change(
        { ...ctx.book, stockSpecs: next },
        "Đã lưu ngưỡng kho · " + r.id,
        undefined,
        close,
        warn,
      );
    } catch (e) {
      warn(e instanceof Error ? e.message : "Kiểm tra ngưỡng.");
    }
  };
  return (
    <Editor
      title={(review ? "Kiểm tra ngưỡng · " : "Ngưỡng kho · ") + r.id}
      error={err}
      dirty={dirty}
      close={close}
      submit={save}
      buttons={
        admin && (
          <>
            {review && (
              <button type="button" onClick={() => see(false)}>
                Quay lại
              </button>
            )}
            <button disabled={!dirty} className="sc-primary">
              {review ? "Lưu ngưỡng" : "Xem tác động"}
            </button>
          </>
        )
      }
    >
      <h3>
        {r.name} · {r.unit}
      </h3>
      <p>
        {[
          r.spec,
          r.color,
          r.origin,
          r.warranty !== undefined ? "Bảo hành " + r.warranty + " tháng" : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p>
        Ngưỡng áp dụng cho tồn khả dụng của mã này. Để trống khi chưa cấu hình.
        Không đổi tồn thực tế hay mức tối thiểu toàn công ty tại CRM.
      </p>
      {review ? (
        <Changes pairs={pairs} />
      ) : (
        <fieldset disabled={!admin}>
          <legend>Quy cách bổ sung</legend>
          <div className="vk-inputs">
            <label>
              Hệ cửa
              <input
                maxLength={100}
                value={draft.system}
                onChange={(e) => set({ ...draft, system: e.target.value })}
              />
            </label>
            <label>
              Độ dày (mm)
              <input
                type="number"
                min="0.001"
                step="0.001"
                value={draft.thickness}
                onChange={(e) => set({ ...draft, thickness: e.target.value })}
              />
            </label>
          </div>
        </fieldset>
      )}
      {measures.map(([k, site]) => {
        const n = m.stock(r.id, site).available;
        return (
          <fieldset key={k} disabled={!admin}>
            <legend>
              {site} · Khả dụng {num(n)} {r.unit}
            </legend>
            {!review && (
              <div className="vk-inputs">
                {(["min", "max"] as const).map((p) => (
                  <label key={p}>
                    {p === "min" ? "Tối thiểu" : "Tối đa"}
                    <input
                      name={k + p}
                      type="number"
                      step="0.001"
                      min="0"
                      value={draft[k][p]}
                      onChange={(e) =>
                        set({
                          ...draft,
                          [k]: { ...draft[k], [p]: e.target.value },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            )}
            <p className="sc-tip">{alertStock(n, draft[k])}</p>
          </fieldset>
        );
      })}
      <details className="dc-history">
        <summary>Lịch sử · {entries.length}</summary>
        {entries.map((v, i) => (
          <p key={i}>
            {new Date(v.at).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}{" "}
            · Giám đốc · {v.value.system} · {v.value.thickness || "—"} mm · HN{" "}
            {lim(v.value.hn)} · HCM {lim(v.value.hcm)}
          </p>
        ))}
      </details>
    </Editor>
  );
}
