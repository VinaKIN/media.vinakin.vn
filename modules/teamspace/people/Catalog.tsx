import { useRef, useState } from "react";
import { Plus, Check, X, SlidersHorizontal } from "lucide-react";
import { useDesk } from "./Desk";
import { extendable, type IntakeField } from "../logic/intake";
import type { Operation } from "../logic/operations";
import { fold } from "../logic/model";

export function CatalogAdd({
  field,
  choose,
  values = [],
}: {
  field: IntakeField;
  choose?: (v: string) => void;
  values?: string[];
}) {
  const { d, save } = useDesk(),
    [editing, set] = useState(false),
    [value, type] = useState("");
  const list = field.options
    ? Object.keys(field.options)
    : (d.catalog?.[field.key] ?? []);
  if (
    !extendable.includes(field.key) &&
    !(field.options && /^x\d+$/.test(field.key))
  )
    return null;
  const additions = Array.from(
    new Set(
      values.filter(
        (x) =>
          x &&
          !list.some((y) => fold(x) === fold(y)) &&
          !/^[=+@-]/.test(x) &&
          x.length <= 100,
      ),
    ),
  );
  const add = async (items: string[]) => {
    if (await save("", { kind: "catalog", key: field.key, values: items })) {
      if (items.length === 1) choose?.(items[0]);
      type("");
      set(false);
    }
  };
  return (
    <div className="px-add">
      {editing ? (
        <>
          <input
            autoFocus
            aria-label={"Giá trị mới cho " + field.label}
            placeholder="Nhập giá trị mới"
            value={value}
            maxLength={100}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (value.trim()) void add([value.trim()]);
              }
            }}
          />
          <button
            type="button"
            className="pp-link"
            disabled={!value.trim()}
            aria-label="Lưu giá trị"
            onClick={() => void add([value.trim()])}
          >
            <Check size={16} />
          </button>
          <button
            type="button"
            className="pp-link"
            aria-label="Hủy thêm"
            onClick={() => set(false)}
          >
            <X size={16} />
          </button>
        </>
      ) : (
        <button
          className="pp-link"
          type="button"
          onClick={() => set(true)}
          aria-label={"Thêm vào " + field.label}
        >
          <Plus size={13} />
          Thêm mới
        </button>
      )}
      {additions.length > 0 && (
        <details>
          <summary>{additions.length} giá trị mới</summary>
          <small>{additions.join(" · ")}</small>
          <button
            type="button"
            className="pp-link"
            onClick={() => void add(additions)}
          >
            Thêm vào danh mục
          </button>
        </details>
      )}
    </div>
  );
}
export function InputCatalog({
  field,
  children,
}: {
  field: IntakeField;
  children: React.ReactNode;
}) {
  const { d } = useDesk();
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref}>
      {children}
      <datalist id={"px-" + field.key}>
        {d.catalog?.[field.key]?.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <CatalogAdd
        field={field}
        choose={(v) =>
          requestAnimationFrame(() => {
            const el = ref.current?.querySelector<
              HTMLInputElement | HTMLSelectElement
            >('[name="' + field.key + '"]');
            if (el) {
              el.value = v;
              el.dispatchEvent(new Event("change", { bubbles: true }));
              el.focus();
            }
          })
        }
      />
    </div>
  );
}
const types = {
  text: "Văn bản",
  number: "Số",
  date: "Ngày",
  email: "Email",
  select: "Danh mục",
};
export function FieldManager() {
  const { d, save } = useDesk();
  const [kind, pick] = useState<keyof typeof types>("text");
  return (
    <section className="pp-box px-manager">
      <h2>
        <SlidersHorizontal size={18} /> Trường hồ sơ & mẫu Excel
      </h2>
      <p>
        Nhân sự quản trị mẫu dùng chung. Trường mới xuất hiện trên biểu mẫu và
        tệp Excel. Chỉ dùng thông tin thông thường. Các trường hạn chế có quy
        trình riêng.
      </p>
      <form
        className="pp-bar"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            data = new FormData(form);
          const c: Operation = {
            kind: "field",
            field: {
              label: String(data.get("label")).trim(),
              type: kind,
              self: data.has("self"),
              required: data.has("required"),
              options:
                kind === "select"
                  ? String(data.get("items"))
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean)
                  : undefined,
            },
          };
          if (await save("", c)) {
            form.reset();
            pick("text");
          }
        }}
      >
        <label>
          Tên trường
          <input
            required
            name="label"
            maxLength={80}
            placeholder="Ví dụ · Ngoại ngữ"
          />
        </label>
        <label>
          Kiểu dữ liệu
          <select
            value={kind}
            onChange={(e) => pick(e.target.value as keyof typeof types)}
          >
            {Object.entries(types).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {kind === "select" && (
          <label>
            Các lựa chọn
            <input required name="items" placeholder="Cơ bản, Thành thạo" />
          </label>
        )}
        <label className="pp-check">
          <input name="required" type="checkbox" />
          Bắt buộc khi thêm
        </label>
        <label className="pp-check">
          <input name="self" type="checkbox" />
          Cho nhân viên xem của mình
        </label>
        <button className="ts-btn ts-main">Thêm trường</button>
      </form>
      {d.fields?.map((f, i) => (
        <div className="pp-line" key={i}>
          <b>{f.label}</b>
          <span>
            {types[f.type]} · {f.required ? "Bắt buộc" : "Tùy chọn"} ·{" "}
            {f.self ? "Nhân sự và chính chủ" : "Chỉ Nhân sự"}
          </span>
        </div>
      ))}
    </section>
  );
}
