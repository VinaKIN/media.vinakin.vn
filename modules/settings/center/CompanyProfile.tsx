import { useState } from "react";
import {
  Building2,
  FileBadge,
  MapPin,
  Network,
  Pencil,
  Copy,
  ArrowUpRight,
} from "lucide-react";
import { useSales } from "../../../components/crm/useSales";
import type { Context } from "../Center";
import { Editor, Changes } from "./Editor";
import { CompanyCounts } from "./DocumentImpact";
import { NetworkMap } from "./NetworkMap";

import { CompanyLogo } from "./CompanyLogo";

const groups = [
  {
    name: "Thông tin chi tiết",
    icon: Building2,
    fields: [
      ["name", "Tên đầy đủ"],
      ["short", "Tên viết tắt"],
      ["business", "Loại hình kinh doanh"],
      ["taxId", "Mã số thuế"],
      ["founded", "Ngày thành lập"],
    ],
  },
  {
    name: "Đăng ký kinh doanh",
    icon: FileBadge,
    fields: [
      ["registration", "Số đăng ký kinh doanh"],
      ["issued", "Ngày cấp"],
      ["place", "Nơi cấp"],
      ["representative", "Người đại diện pháp luật"],
      ["title", "Chức danh"],
    ],
  },
  {
    name: "Thông tin liên hệ",
    icon: MapPin,
    fields: [
      ["address", "Địa chỉ"],
      ["city", "Tỉnh, thành phố"],
      ["district", "Quận, huyện"],
      ["ward", "Xã, phường"],
      ["phone", "Điện thoại"],
      ["fax", "Fax"],
      ["email", "Email"],
      ["website", "Website"],
    ],
  },
] as const;
const fields = [
  ...groups.flatMap((g) => [...g.fields]),
  ["footer", "Lời cuối trên mẫu in"],
  ["logo", "In logo VinaKIN"],
] as const;
const empty = {
  short: "",
  business: "",
  founded: "",
  registration: "",
  issued: "",
  place: "",
  representative: "",
  title: "",
  city: "",
  district: "",
  ward: "",
  fax: "",
  website: "",
};
const date = (key: string) => key === "founded" || key === "issued";
const format = (key: string, v: string) =>
  date(key) ? v.split("-").reverse().join("/") : v;
export function CompanyProfile(ctx: Context) {
  const m = useSales(),
    c = m.db.settings?.company,
    can = ctx.actor === "director";
  const [copy, note] = useState(""),
    [saved, tell] = useState("");
  const [open, set] = useState(false);
  const data: Record<string, string> = {
    name: c?.name || "VinaKIN Group",
    taxId: c?.taxId || "",
    address: c?.address || "",
    phone: c?.phone || "",
    email: c?.email || "",
    footer: c?.footer || "",
    logo: c?.logo ? "Có" : "Không",
    ...empty,
    ...c?.profile,
  };
  if (!can)
    return (
      <div className="sc-overgrid">
        <article>
          <h2>VinaKIN · Mô hình hoạt động</h2>
          <p>3 showroom · 2 kho</p>
          <p>
            Giám đốc chỉnh sửa hồ sơ công ty. Thông tin nhận tiền theo quy trình
            riêng.
          </p>
        </article>
        <NetworkMap ctx={ctx} />
      </div>
    );
  const count = groups
    .flatMap((g) => [...g.fields])
    .filter(([key]) => data[key]).length;
  return (
    <>
      <article className="vk-profile">
        <div className="vk-bar">
          <div className="vk-brand">
            <div className="vk-mark">
              {c?.logoVersion ? (
                c.logo ? (
                  <CompanyLogo version={c.logoVersion} />
                ) : (
                  <Building2 size={32} />
                )
              ) : m.portable ? (
                <span
                  role="img"
                  aria-label="VinaKIN"
                  style={{
                    background:
                      "url(assets/logo/vinakin-logo.svg) center/contain no-repeat",
                    width: 40,
                    height: 40,
                  }}
                />
              ) : (
                <Building2 size={32} />
              )}
            </div>
            <div>
              <h2>{data.name}</h2>
              <small>
                {data.short || "Một công ty"} · Mẫu in v{ctx.companyVersion} ·{" "}
                {count}/18 trường đã điền
              </small>
              <div className="vk-progress">
                <i style={{ width: (100 * count) / 18 + "%" }} />
              </div>
            </div>
          </div>
          <div className="vk-tools">
            {m.portable && (
              <a
                className="dc-button"
                href={
                  (location.pathname.endsWith("/v5/settings.html")
                    ? ""
                    : "v5/") + "permissions.html#5.3"
                }
              >
                Quản lý logo
              </a>
            )}
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText("VK-MAU-01");
                  note("Đã sao chép mã công ty.");
                } catch {
                  note("Chọn mã VK-MAU-01 để sao chép thủ công.");
                }
              }}
            >
              <Copy size={15} /> VK-MAU-01
            </button>
            <button
              className="sc-primary"
              onClick={() => {
                set(true);
                tell("");
              }}
            >
              <Pencil size={15} />
              Chỉnh sửa
            </button>
          </div>
        </div>
        {(copy || saved) && <p role="status">{saved || copy}</p>}
      </article>
      <div className="vk-grid">
        {groups.map(({ name, icon: Icon, fields: inputs }) => (
          <article key={name}>
            <h2>
              <Icon size={19} />
              {name}
            </h2>
            <dl className="vk-facts">
              {inputs.map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{format(key, data[key]) || <small>Chưa nhập</small>}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
        <article>
          <h2>
            <Network size={19} />
            Mô hình hoạt động
          </h2>
          <p>3 showroom · Hà Nội, Đà Nẵng, TP.HCM</p>
          <p>2 kho · Hà Nội và TP.HCM</p>
          <a href="#org/unit" className="sc-row">
            Cơ cấu tổ chức <ArrowUpRight size={17} />
          </a>
          <a href="#prints/review" className="sc-row">
            Đối chiếu báo giá và đơn hàng <ArrowUpRight size={17} />
          </a>
          <div className="sc-tip">
            Logo trên mẫu in · {data.logo}
            {m.portable && (
              <p>
                Chọn Quản lý logo để tải, thay hoặc gỡ ảnh. Chứng từ đã phát
                hành giữ nguyên phiên bản.
              </p>
            )}
            <p>{data.footer || "Chưa nhập lời cuối trên mẫu in."}</p>
          </div>
          <p>Tài khoản nhận tiền do Kế toán trình và Giám đốc duyệt riêng.</p>
        </article>
      </div>
      {open && (
        <CompanyForm
          initial={data}
          version={ctx.companyVersion}
          close={() => set(false)}
          saved={() => {
            set(false);
            tell("Đã lưu hồ sơ. Xem lại mẫu in trước khi phát hành.");
          }}
        />
      )}
    </>
  );
}
function CompanyForm({
  initial,
  version,
  close,
  saved,
}: {
  initial: Record<string, string>;
  version: number;
  close: () => void;
  saved: () => void;
}) {
  const m = useSales(),
    [start] = useState(initial),
    [v, set] = useState(start),
    [base] = useState(version),
    [review, show] = useState(false),
    [error, warn] = useState("");
  const pairs: [string, string, string][] = fields.map(([k, label]) => [
    label,
    format(k, start[k]),
    format(k, v[k].trim()),
  ]);
  const dirty = pairs.some(([, a, b]) => a !== b);
  const change = (key: string, val: string) => {
    set({ ...v, [key]: val });
    warn("");
  };
  const submit = () => {
    if (!dirty) return;
    const data = Object.fromEntries(
      Object.entries(v).map(([k, val]) => [k, val.trim()]),
    );
    if (!data.name) return warn("Nhập tên đầy đủ.");
    if (
      data.taxId &&
      !/^\d{10}(-?\d{3})?$/.test(data.taxId) &&
      data.taxId !== start.taxId
    )
      return warn("Mã số thuế mẫu gồm 10 hoặc 13 chữ số.");
    if (
      data.email &&
      !/^[^@\s]+@example\.test$/i.test(data.email) &&
      data.email !== start.email
    )
      return warn("Dùng địa chỉ mẫu @example.test.");
    if (data.website && !/^https?:\/\/[\w.-]+\.test(\/.*)?$/.test(data.website))
      return warn("Dùng website mẫu, ví dụ https://congty.test");
    if (
      [data.phone, data.fax].some(
        (s) => s && !/^[\d ()+.-]{7,20}$/.test(s) && s !== start.phone,
      )
    )
      return warn("Kiểm tra số điện thoại và fax.");
    if (version !== base)
      return warn("Hồ sơ đã thay đổi ở nơi khác. Đóng và mở lại để kiểm tra.");
    if (!review) {
      show(true);
      return;
    }
    const profile = { ...empty };
    for (const key of Object.keys(profile) as (keyof typeof empty)[])
      profile[key] = data[key];
    const { name, taxId, phone, email, address, footer } = data;
    if (
      m.run({
        id: "settings",
        action: "save",
        data: {
          company: {
            ...m.db.settings?.company,
            name,
            taxId,
            phone,
            email,
            address,
            footer,
            logo: data.logo === "Có",
            bank: m.db.settings?.company?.bank ?? "",
            profile,
          },
        },
      })
    )
      saved();
    else warn("Chưa lưu được. Kiểm tra phiên bản hồ sơ và dữ liệu nhập.");
  };
  return (
    <Editor
      title={review ? "Đối chiếu trước khi lưu" : "Chỉnh sửa thông tin công ty"}
      dirty={dirty}
      close={close}
      submit={submit}
      error={error}
      buttons={
        <>
          {review && (
            <button type="button" onClick={() => show(false)}>
              Quay lại
            </button>
          )}
          <button
            key={String(review)}
            type="submit"
            className="sc-primary"
            disabled={!dirty}
          >
            {review ? "Lưu hồ sơ" : "Xem tác động"}
          </button>
        </>
      }
    >
      {review ? (
        <>
          <CompanyCounts />
          <Changes pairs={pairs} />
        </>
      ) : (
        <>
          <p>
            Chỉ nhập thông tin giả định. Mã công ty VK-MAU-01 được giữ cố định.
          </p>
          <button
            type="button"
            onClick={() => {
              const fill = {
                short: "VK mẫu",
                business: "Doanh nghiệp",
                taxId: "0000000000",
                founded: "2020-01-02",
                registration: "DK-MAU-01",
                issued: "2020-01-02",
                place: "Hà Nội",
                representative: "Đại diện mẫu",
                title: "Giám đốc",
                address: "Showroom mẫu 01",
                city: "Hà Nội",
                district: "Khu vực mẫu",
                ward: "Phường mẫu",
                phone: "0900 000 001",
                fax: "000 000 000",
                email: "lienhe@example.test",
                website: "https://vinakin.example.test",
              };
              set({
                ...v,
                ...Object.fromEntries(
                  Object.entries(fill).filter(([k]) => !v[k]),
                ),
              });
              warn("");
            }}
          >
            Điền mẫu vào ô trống
          </button>
          {[...groups, { name: "Mẫu in", fields: fields.slice(-2) }].map(
            (g) => (
              <fieldset key={g.name}>
                <legend>{g.name}</legend>
                <div className="vk-inputs">
                  {g.fields.map(([k, label]) => (
                    <label key={k}>
                      {label}
                      {k === "name" ? " *" : ""}
                      {k === "logo" ? (
                        <select
                          value={v[k]}
                          onChange={(e) => change(k, e.target.value)}
                        >
                          <option>Có</option>
                          <option>Không</option>
                        </select>
                      ) : (
                        <input
                          name={k}
                          required={k === "name"}
                          type={
                            date(k)
                              ? "date"
                              : k === "email"
                                ? "email"
                                : k === "website"
                                  ? "url"
                                  : "text"
                          }
                          placeholder={
                            k === "email"
                              ? "ten@example.test"
                              : k === "website"
                                ? "https://congty.test"
                                : ""
                          }
                          maxLength={250}
                          value={v[k]}
                          onChange={(e) => change(k, e.target.value)}
                        />
                      )}
                    </label>
                  ))}
                </div>
              </fieldset>
            ),
          )}
        </>
      )}
    </Editor>
  );
}
