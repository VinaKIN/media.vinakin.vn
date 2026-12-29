import { demoNow } from "../../../lib/group/demo";
import { salesKey, type Row } from "../../../lib/crm/sales-model";
import { seedAll } from "../../../lib/crm/sales-seed-web";
import {
  execute,
  loadChanges,
  writeChanges,
} from "../../../lib/crm/sales-store";

type Company = NonNullable<Row["company"]>;
type Fields = Record<string, string>;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function companyFields(c: Company) {
  const p = c.profile;
  return {
    name: c.name,
    number: c.taxId,
    address: c.address,
    phone: c.phone,
    contact: c.email,
    short: p?.short ?? "",
    type: p?.business ?? "",
    established: p?.founded ?? "",
    registration: p?.registration ?? "",
    issued: p?.issued ?? "",
    place: p?.place ?? "",
    representative: p?.representative ?? "",
    position: p?.title ?? "",
    website: p?.website ?? "",
  };
}

export function fromLibrary(input: Fields, old?: Company): Company {
  const { name, number = "", phone = "", contact = "", website = "" } = input;
  if (!name?.trim()) throw Error("Nhập tên đầy đủ.");
  if (number && !/^\d{10}(-?\d{3})?$/.test(number) && number !== old?.taxId)
    throw Error("Mã số thuế mẫu gồm 10 hoặc 13 chữ số.");
  if (
    contact &&
    !/^[^@\s]+@example\.test$/i.test(contact) &&
    contact !== old?.email
  )
    throw Error("Chỉ dùng email mẫu @example.test.");
  if (website && !/^https?:\/\/[\w.-]+\.test(\/.*)?$/.test(website))
    throw Error("Chỉ dùng website mẫu .test.");
  if (phone && !/^[\d ()+.-]{7,20}$/.test(phone) && phone !== old?.phone)
    throw Error("Kiểm tra số điện thoại mẫu.");
  return {
    ...old,
    name,
    address: input.address ?? "",
    taxId: number,
    phone,
    email: contact,
    bank: old?.bank ?? "",
    footer: old?.footer ?? "",
    profile: {
      city: "",
      district: "",
      ward: "",
      fax: "",
      ...old?.profile,
      short: input.short ?? "",
      business: input.type ?? "",
      founded: input.established ?? "",
      registration: input.registration ?? "",
      issued: input.issued ?? "",
      place: input.place ?? "",
      representative: input.representative ?? "",
      title: input.position ?? "",
      website,
    },
  };
}

export function companySnapshot(storage: StorageLike) {
  const raw = storage.getItem(salesKey);
  const delta = loadChanges(raw);
  if (!delta)
    throw Error("Không đọc được hồ sơ. Đã khóa ghi để bảo vệ dữ liệu.");
  const row = delta.rows.settings;
  return {
    raw,
    delta,
    company: row?.company,
    version: row?.companyVersion ?? 1,
  };
}

// Use the same versioned command as the CRM, including its checks for bank details.
export function commitCompany(
  storage: StorageLike,
  version: number,
  input: Fields,
  director: boolean,
  logoVersion?: number,
  removed = false,
) {
  if (!director) throw Error("Chỉ Giám đốc được cập nhật hồ sơ công ty.");
  const before = companySnapshot(storage);
  if (version !== before.version)
    throw Error("Hồ sơ đã thay đổi. Tải lại trước khi lưu.");
  const next = fromLibrary(input, before.company);
  if (logoVersion !== undefined) {
    next.logoVersion = logoVersion;
    next.logo = !removed;
  }
  const changes = execute(
    seedAll(demoNow),
    before.delta,
    "director",
    { id: "settings", action: "save", data: { company: next } },
    demoNow,
  );
  writeChanges(storage, before.raw, changes);
  const raw = storage.getItem(salesKey);
  return {
    version: changes.rows.settings.companyVersion ?? 1,
    undo: () => {
      if (storage.getItem(salesKey) === raw)
        writeChanges(storage, raw, before.raw === null ? null : before.delta);
    },
  };
}
