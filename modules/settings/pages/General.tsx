import { useState } from "react";
import { CompanyCounts } from "../center/DocumentImpact";
import { useSales } from "../../../components/crm/useSales";
import { leadTab } from "../../../lib/crm/after-view";
import { ensure, num } from "../../../lib/crm/sales-calc";
import { type Row } from "../../../lib/crm/sales-model";
import { type Command } from "../../../lib/crm/sales-store";
import type { PageSlug } from "../../../config/group.config";
import {
  carries,
  listFields,
  listKeys,
  listNames,
  listOf,
  lockedWords,
  sameWord,
  wordsOf,
  type ListKey,
} from "../logic/lists";
import {
  Dialog,
  EditButton,
  FactsList,
  Field,
  read,
  SettingHead,
  type Place,
} from "./kit";

const companyFields = [
  ["name", "Tên công ty"],
  ["address", "Địa chỉ"],
  ["taxId", "Mã số thuế"],
  ["phone", "Điện thoại"],
  ["email", "Email"],
  ["bank", "Tài khoản nhận tiền"],
  ["footer", "Lời cuối trên mẫu in"],
] as const;
export function Company() {
  const m = useSales(),
    c = m.db.settings?.company,
    can = m.role === "director",
    [open, show] = useState(false);
  return (
    <>
      <SettingHead
        used={[
          ["Mẫu in", "crm-all", { tab: "Thiết lập", section: "prints" }],
          ["Báo giá", "crm-quotes"],
          ["Đơn hàng", "crm-orders"],
        ]}
        keys={["company"]}
        can={can}
      />
      <FactsList
        items={[
          ...companyFields.map(([k, label]): [string, string | undefined] => [
            label,
            c?.[k],
          ]),
          ["Logo mẫu", c?.logo ? "Có in" : "Không in"],
        ]}
      />
      <EditButton can={can} label="Sửa thông tin" onClick={() => show(true)} />
      {open && (
        <Dialog
          title="Thông tin công ty"
          onClose={() => show(false)}
          onSave={(f) => {
            const company = {
              ...c,
              ...Object.fromEntries(
                companyFields.map(([k]) => [k, k === "bank" ? c?.bank ?? "" : read(f, k)]),
              ),
              logo: f.has("logo"),
            } as unknown as NonNullable<Row["company"]>;
            if (
              m.run(
                { id: "settings", action: "save", data: { company } },
                "Đã lưu thông tin công ty.",
              )
            )
              show(false);
          }}
        >
          <p>Đây là trang công khai. Chỉ nhập thông tin mẫu khi dùng thử.</p>
          <CompanyCounts />
          <div className="sx-fields">
            <a href={m.portable?"settings.html#company":"/settings#company"}>Tài khoản nhận tiền · Kế toán trình, Giám đốc duyệt</a>
            {companyFields.filter(([k])=>k!=="bank").map(([k, label]) => (
              <Field
                key={k}
                name={k}
                label={label}
                value={c?.[k]}
                required={k === "name"}
              />
            ))}
          </div>
          <label>
            <span>
              <input type="checkbox" name="logo" defaultChecked={!!c?.logo} />{" "}
              In logo mẫu
            </span>
          </label>
        </Dialog>
      )}
    </>
  );
}
export function Places() {
  return (
    <>
      <SettingHead
        used={[
          ["Đơn hàng", "crm-orders"],
          ["Tồn kho", "crm-products", { tab: "Tồn kho" }],
          ["Khách hàng", "crm-customers"],
        ]}
      />
      <table>
        <thead>
          <tr>
            <th>Nơi</th>
            <th>Showroom</th>
            <th>Kho xuất hàng</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["Hà Nội", "Có", "Có"],
            ["Đà Nẵng", "Có", "Không"],
            ["TP.HCM", "Có", "Có"],
          ].map((r) => (
            <tr key={r[0]}>
              {r.map((v, i) => (
                <td key={i}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Đà Nẵng chỉ là showroom. Tồn mẫu còn ghi ở đó chỉ chuyển đi được, không
        nhập thêm. Danh sách này cố định trong bản dùng thử.
      </p>
    </>
  );
}

const screens: Record<string, [string, PageSlug, Record<string, string>?]> = {
  customer: ["Khách hàng", "crm-customers"],
  lead: ["Tiềm năng", "crm-customers", { tab: leadTab }],
  contact: ["Liên hệ", "crm-contacts"],
  deal: ["Cơ hội", "crm-deals"],
  order: ["Đơn hàng", "crm-orders"],
  product: ["Hàng hóa", "crm-products"],
  activity: ["Hoạt động", "crm-activities"],
  return: ["Trả hàng", "crm-orders", { tab: "Trả hàng" }],
  note: ["Tài liệu của khách", "crm-customers"],
};
const holders = (rows: Row[], key: ListKey, word: string) =>
  rows.filter((r) => carries(key, r) && wordsOf(key, r).includes(word));
export function ListsPage() {
  const m = useSales(),
    key = listKeys.find((k) => k === m.params.list) ?? listKeys[0],
    items = listOf(m.db.settings?.lists, key),
    rows = Object.values(m.db),
    locked = lockedWords[key] ?? [],
    [editing, edit] = useState<string>();
  const used = new Map<string, number>();
  for (const r of rows)
    if (carries(key, r))
      for (const w of wordsOf(key, r)) used.set(w, (used.get(w) ?? 0) + 1);
  const strays = [...used.keys()].filter(
    (v) => !items.some((x) => x.name === v),
  );
  const save = (next: typeof items, message?: string) =>
    m.run(
      {
        id: "settings",
        action: "save",
        data: { lists: { ...m.db.settings?.lists, [key]: next } },
      },
      message,
    );
  function swap(i: number, by: number) {
    const next = [...items];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    save(next, "Đã đổi thứ tự.");
  }
  return (
    <>
      <label className="sx-label st-pick">
        Danh mục
        <select
          value={key}
          onChange={(e) => m.set({ list: e.target.value }, true)}
        >
          {listKeys.map((k) => (
            <option key={k} value={k}>
              {listNames[k]}
            </option>
          ))}
        </select>
      </label>
      <SettingHead
        used={listFields[key].kinds
          .flatMap((k): Place[] => (screens[k] ? [screens[k]] : []))
          .concat([
            [
              "Nhập dữ liệu",
              "crm-all",
              { tab: "Thiết lập", section: "import" },
            ],
          ])}
        keys={["lists"]}
      />
      <form
        className="sx-line"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            name = read(new FormData(form), "word");
          if (!name) {
            form.querySelector("input")?.focus();
            return m.warn("Nhập giá trị cần thêm.");
          }
          if (items.some((x) => sameWord(x.name, name)))
            return m.warn('"' + name + '" đã có trong danh mục.');
          if (save([...items, { name }], "Đã thêm " + name + ".")) form.reset();
        }}
      >
        <label>
          Thêm giá trị
          <input name="word" maxLength={120} />
        </label>
        <button type="submit">Thêm</button>
      </form>
      <div className="st-list">
        {items.map((x, i) => (
          <div key={x.name} className={x.off ? "off" : ""}>
            <b>{x.name}</b>
            <small>
              {num(used.get(x.name) ?? 0)} hồ sơ{x.off ? " · Đang ẩn" : ""}
              {locked.includes(x.name) ? " · Dùng trong tính toán" : ""}
            </small>
            <span>
              <button
                type="button"
                aria-label={"Đưa " + x.name + " lên"}
                disabled={!i}
                onClick={() => swap(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={"Đưa " + x.name + " xuống"}
                disabled={i === items.length - 1}
                onClick={() => swap(i, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() =>
                  save(
                    items.map((y) =>
                      y === x
                        ? { name: x.name, ...(x.off ? {} : { off: true }) }
                        : y,
                    ),
                    (x.off ? "Đã hiện " : "Đã ẩn ") + x.name + ".",
                  )
                }
              >
                {x.off ? "Hiện" : "Ẩn"}
              </button>
              {!locked.includes(x.name) && (
                <button type="button" onClick={() => edit(x.name)}>
                  Đổi tên, gộp
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
      {!!strays.length && (
        <>
          <h3>Giá trị ngoài danh mục đang có trong hồ sơ</h3>
          <div className="st-list">
            {strays.slice(0, 50).map((v) => (
              <div key={v}>
                <b>{v}</b>
                <small>{used.get(v)} hồ sơ</small>
                <span>
                  <button
                    type="button"
                    onClick={() =>
                      save([...items, { name: v }], "Đã thêm " + v + ".")
                    }
                  >
                    Thêm vào danh mục
                  </button>
                  <button type="button" onClick={() => edit(v)}>
                    Đổi tên, gộp
                  </button>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      {editing !== undefined && (
        <Rename
          key={editing}
          list={key}
          word={editing}
          close={() => edit(undefined)}
        />
      )}
    </>
  );
}
function Rename({
  list,
  word,
  close,
}: {
  list: ListKey;
  word: string;
  close: () => void;
}) {
  const m = useSales(),
    items = listOf(m.db.settings?.lists, list),
    all = holders(Object.values(m.db), list, word);
  return (
    <Dialog
      title={"Đổi tên hoặc gộp · " + word}
      save="Áp dụng"
      onClose={close}
      onSave={(f) => {
        const name = read(f, "into") || read(f, "name");
        ensure(name && name !== word, "Nhập tên mới hoặc chọn giá trị để gộp.");
        const twin = items.find(
            (x) => sameWord(x.name, name) && x.name !== word,
          ),
          final = twin?.name ?? name;
        const next = twin
          ? items.filter((x) => x.name !== word)
          : items.some((x) => x.name === word)
            ? items.map((x) => (x.name === word ? { ...x, name: final } : x))
            : [...items, { name: final }];
        const command: Command = {
          id: "settings",
          action: "relabel",
          include: [list, word, final],
          data: { lists: { ...m.db.settings?.lists, [list]: next } },
        };
        if (
          m.run(
            command,
            (twin ? "Đã gộp " : "Đã đổi ") +
              word +
              " thành " +
              final +
              " ở " +
              all.length +
              " hồ sơ.",
          )
        )
          close();
      }}
    >
      <p role="status">
        Sẽ đổi chữ ở {num(all.length)} hồ sơ, gồm cả hồ sơ đã đóng để báo cáo
        còn một dòng. Số tiền và trạng thái không đổi.
      </p>
      <div className="sx-fields">
        <Field name="name" label="Tên mới" value={word} />
        <Field
          name="into"
          label="Hoặc gộp vào"
          options={items.map((x) => x.name).filter((x) => x !== word)}
        />
      </div>
    </Dialog>
  );
}

const coded: [Row["kind"], string][] = [
  ["customer", "Khách hàng"],
  ["lead", "Tiềm năng"],
  ["contact", "Liên hệ"],
  ["deal", "Cơ hội"],
  ["quote", "Báo giá"],
  ["order", "Đơn hàng"],
  ["product", "Hàng hóa"],
  ["movement", "Phiếu kho"],
  ["return", "Trả hàng"],
  ["refund", "Hoàn tiền"],
  ["invoice", "Đề nghị hóa đơn"],
  ["warranty", "Bảo hành"],
  ["care", "Chăm sóc"],
  ["stockout", "Yêu cầu xuất kho"],
  ["purchase", "Yêu cầu mua"],
];
export function Codes() {
  const m = useSales();
  return (
    <>
      <SettingHead
        used={[
          ["Khách hàng", "crm-customers"],
          ["Báo giá", "crm-quotes"],
          ["Đơn hàng", "crm-orders"],
        ]}
      />
      <p>
        Chỉ xem. Nhiều chỗ dùng tiền tố và độ dài mã để nhận loại hồ sơ và cấp
        số kế tiếp, nên bản này không cho đổi. Mã trong Thùng rác không cấp lại.
      </p>
      <table>
        <thead>
          <tr>
            <th>Loại</th>
            <th>Tiền tố</th>
            <th>Mã kế tiếp</th>
            <th>Đang có</th>
          </tr>
        </thead>
        <tbody>
          {coded.map(([k, name]) => (
            <tr key={k}>
              <td>{name}</td>
              <td>{m.next(k).replace(/\d+$/, "")}</td>
              <td>{m.next(k)}</td>
              <td>{num(m.rows(k).length)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
