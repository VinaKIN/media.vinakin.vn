import {
  type Flow,
  type Job,
  type RecordData,
  display,
  must,
  byStep,
  fold,
} from "./board";
export const header = [
  "Mã nhóm",
  "Tên nhiệm vụ",
  "Dòng sản phẩm",
  "Người nhận",
  "Giai đoạn",
  "Nhãn",
  "Mô tả",
];
export function rows(f: Flow, jobs: Job[], table = false) {
  return [
    [...header, ...f.fields.map((x) => x.name)],
    ...jobs.flatMap((j) =>
      (table && j.lines.length ? j.lines : [""]).map((l) => [
        j.id,
        j.title,
        l,
        display(j.owner),
        byStep(f, j.stage)?.name ?? "",
        j.tag,
        j.note,
        ...f.fields.map(
          (x) =>
            j.files[x.id]?.map((t) => t.name).join(", ") || j.data[x.id] || "",
        ),
      ]),
    ),
  ];
}
export type Imported = {
  title: string;
  lines: string[];
  data: RecordData;
  tag: string;
  note: string;
};
export function fromRows(f: Flow, sheet: string[][], kind: string) {
  must(
    sheet.length > 1 && sheet.length <= 2001,
    "Cần từ 1 đến 2.000 dòng dữ liệu",
  );
  const cols = sheet[0].map((s) => fold(s || "")),
    ix = (s: string) => cols.indexOf(fold(s));
  must(ix(header[1]) >= 0, "Thiếu cột Tên nhiệm vụ");
  const out = new Map<string, Imported>();
  for (const [i, r] of sheet.slice(1).entries()) {
    const get = (k: string) => (r[ix(k)] || "").trim();
    if (!r.some((v) => v?.trim())) continue;
    const group =
      kind === "one" ? "one" : kind === "many" ? get(header[0]) : String(i);
    must(group, "Thiếu mã nhóm ở dòng " + (i + 2));
    const old = out.get(group);
    const title = get(header[1]) || old?.title;
    must(title, "Thiếu tên nhiệm vụ ở dòng " + (i + 2));
    must(!old || title === old.title, "Một mã nhóm có nhiều tên nhiệm vụ");
    const item: Imported = old || {
      title,
      lines: [],
      data: {},
      tag: get(header[5]),
      note: get(header[6]),
    };
    if (get(header[2])) item.lines.push(get(header[2]));
    for (const x of f.fields) {
      const v = get(x.name);
      if (!v || x.type.toLowerCase().includes("tập tin")) continue;
      must(
        !item.data[x.id] || item.data[x.id] === v,
        "Dữ liệu không đồng nhất ở dòng " + (i + 2) + " · " + x.name,
      );
      item.data[x.id] = v;
    }
    out.set(group, item);
  }
  must(out.size, "Không có dòng để nhập");
  return Array.from(out.values());
}
export function jsonRows(raw: string) {
  const all: unknown = JSON.parse(raw);
  must(
    Array.isArray(all) &&
      all.length > 0 &&
      all.length <= 2000 &&
      all.every((r) => r && typeof r === "object" && !Array.isArray(r)),
    "Cần danh sách đối tượng JSON",
  );
  const keys = Object.keys(all[0]);
  return [keys, ...all.map((r) => keys.map((k) => String(r[k] ?? "")))];
}
