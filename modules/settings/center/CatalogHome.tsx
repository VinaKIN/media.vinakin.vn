import { useState } from "react";
import {
  Network,
  Users,
  ContactRound,
  Folders,
  Building2,
  Factory,
  Boxes,
  Warehouse,
  ArrowUpRight,
  BriefcaseBusiness,
  PackageSearch,
  ArrowRight,
  FileClock,
} from "lucide-react";
import { searchApp } from "../../../components/crm/launcher-behavior";
import { useSales } from "../../../components/crm/useSales";
import { active, type Registry, type Family } from "../logic/registry";
import type { Actor } from "../logic/control";
export type Staff = { id: string; name: string; org: string; title: string };
const categories = [
  [
    "Tổ chức và nhân sự",
    [
      [
        "org",
        "unit",
        "Cơ cấu tổ chức",
        "Đơn vị, cấp trên, trưởng đơn vị",
        Network,
      ],
      [
        "org",
        "staff",
        "Nhân viên / Người dùng",
        "Ghép hồ sơ nhân sự và tài khoản",
        Users,
      ],
      [
        "org",
        "position",
        "Vị trí công việc",
        "Đơn vị, nhóm vị trí, chức danh",
        BriefcaseBusiness,
      ],
    ],
  ],
  [
    "Khách hàng và đối tác",
    [
      [
        "catalog",
        "customerGroup",
        "Nhóm khách hàng",
        "Cây nhóm và mã CRM liên kết",
        Folders,
      ],
      [
        "catalog",
        "customers",
        "Khách hàng",
        "Thông tin, người phụ trách và phát sinh",
        ContactRound,
      ],
      [
        "catalog",
        "supplierGroup",
        "Nhóm nhà cung cấp",
        "Phân cấp và nhà cung cấp trong nhóm",
        Factory,
      ],
      [
        "catalog",
        "supplier",
        "Nhà cung cấp",
        "Mã số thuế và đề nghị mua",
        Building2,
      ],
    ],
  ],
  [
    "Vật tư và kho",
    [
      [
        "catalog",
        "materialGroup",
        "Nhóm vật tư hàng hóa",
        "Cây nhóm và lịch sử thay đổi",
        Boxes,
      ],
      [
        "catalog",
        "products",
        "Vật tư hàng hóa",
        "Quy cách, bảo hành và tồn kho",
        PackageSearch,
      ],
      [
        "catalog",
        "warehouse",
        "Kho",
        "Địa chỉ và lịch sử luân chuyển",
        Warehouse,
      ],
    ],
  ],
] as const;
export function CatalogHome({
  reg,
  actor,
  staff,
  visible,
}: {
  reg: Registry;
  actor: Actor;
  staff: Staff[] | null;
  visible: (a: Actor, page: string, key: string) => boolean;
}) {
  const m = useSales(),
    [q, find] = useState("");
  const groups = categories
    .map(([heading, entries]) => ({
      heading,
      entries: entries.filter(
        ([page, key, label, hint]) =>
          visible(
            actor,
            page,
            key === "staff" && actor === "admin" ? "user" : key,
          ) &&
          searchApp(heading + " " + label + " " + hint).includes(searchApp(q)),
      ),
    }))
    .filter((g) => g.entries.length);
  const count = (k: string) =>
    k === "staff" && actor === "admin"
      ? active(reg.rows, "user").length
      : k === "staff"
        ? (staff?.length ?? "—")
        : k === "customers" || k === "products"
          ? m
              .rows(k === "products" ? "product" : "customer")
              .filter((x) => !x.mergedInto).length
          : active(reg.rows, k as Family).length;
  const assigned = new Set(
    active(reg.rows, "user")
      .map((v) => v.data.person)
      .filter(Boolean),
  );
  return (
    <article className="dc-hub">
      <div className="dc-head">
        <div>
          <h2>Danh mục theo chức năng</h2>
          <small>Chọn một mục để tra cứu hoặc cập nhật theo quyền.</small>
        </div>
        <input
          type="search"
          placeholder="Tìm danh mục, chức năng…"
          value={q}
          onChange={(e) => find(e.target.value)}
          aria-label="Tìm danh mục"
        />
      </div>
      {groups.length ? (
        <div className="dc-grid">
          {groups.map(({ entries, heading }) => (
            <section key={heading}>
              <h3>{heading}</h3>
              {entries.map(([page, key, label, hint, Icon]) => (
                <a
                  key={key}
                  href={
                    "#" +
                    page +
                    "/" +
                    (key === "staff" && actor === "admin" ? "user" : key)
                  }
                >
                  <i>
                    <Icon size={19} />
                  </i>
                  <span>
                    <b>
                      {key === "staff" && actor === "admin"
                        ? "Người dùng"
                        : label}
                    </b>
                    <small>{hint}</small>
                  </span>
                  <strong>{count(key)}</strong>
                  <ArrowRight size={15} />
                </a>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <p className="sc-tip">
          {q
            ? "Không tìm thấy danh mục phù hợp."
            : "Vai trò này có thể xem các mục vận hành được phép bên dưới."}
        </p>
      )}
      <div className="dc-links">
        {visible(actor, "org", "staff") && (
          <a href="#org/staff">
            <Users size={16} />
            {staff
              ? staff.filter((x) => !assigned.has(x.id)).length +
                " nhân viên chưa ghép"
              : "Kiểm tra mã nhân viên"}
          </a>
        )}
        {visible(actor, "org", "user") && (
          <a href="#roles">
            <FileClock size={16} /> Quản lý tài khoản <ArrowUpRight size={15} />
          </a>
        )}
        {actor === "director" && (
          <a href="#org/territories">
            Phân vùng kinh doanh <ArrowUpRight size={15} />
          </a>
        )}
        {actor === "director" && (
          <a href="#catalog/general">
            Thiết lập chung <ArrowUpRight size={15} />
          </a>
        )}
        {visible(actor,"catalog","operations") && <a href="#catalog/operations">
          Vận hành kho <ArrowUpRight size={15} />
        </a>}
      </div>
    </article>
  );
}
