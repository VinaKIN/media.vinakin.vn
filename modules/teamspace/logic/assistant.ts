import {
  normalizeHeader,
  restrictedHeader,
  aliases,
  intakeDetails,
} from "./intake";
const fields = [
  { key: "name", label: "Họ và tên" },
  { key: "birthday", label: "Ngày sinh" },
  ...intakeDetails.filter((f) =>
    [
      "phone",
      "personalEmail",
      "address",
      "appliedPosition",
      "education",
      "skills",
      "major",
      "experience",
      "appliedOn",
    ].includes(f.key),
  ),
];
// Phân loại nhãn bằng láng giềng gần nhất trên từng cặp ký tự.
// Chỉ so sánh tiêu đề với ví dụ cố định. Không học hoặc lưu giá trị của người dùng.
const examples: Record<string, string[]> = {
  name: ["họ tên ứng viên", "tên đầy đủ", "full name"],
  phone: ["số liên lạc", "số di động", "điện thoại liên hệ", "mobile phone"],
  birthday: ["ngày tháng năm sinh", "date of birth"],
  personalEmail: ["email", "địa chỉ email cá nhân", "thư điện tử cá nhân"],
  address: ["chỗ ở hiện nay", "nơi ở hiện tại", "địa chỉ liên hệ"],
  appliedPosition: [
    "vị trí dự tuyển",
    "công việc ứng tuyển",
    "chức danh ứng tuyển",
  ],
  education: ["bằng cấp cao nhất", "trình độ văn hóa"],
  skills: ["kỹ năng chuyên môn", "kỹ năng chính"],
  major: ["ngành học", "ngành đào tạo"],
  experience: ["kinh nghiệm làm việc"],
};
function vector(label: string) {
  const text =
    " " +
    normalizeHeader(label)
      .replace(/[^a-z0-9]+/g, " ")
      .trim() +
    " ";
  return new Set(
    Array.from({ length: text.length - 1 }, (_, i) => text.slice(i, i + 2)),
  );
}
const training = fields.flatMap((f) =>
  [f.label, ...(aliases[f.key] ?? []), ...(examples[f.key] ?? [])].map(
    (label) => ({ key: f.key, features: vector(label) }),
  ),
);
export function suggestLabel(label: string) {
  if (
    !label ||
    label.length > 60 ||
    restrictedHeader(label) ||
    /khan cap|nguoi than|co quan|cong ty|bao lanh|quan ly|nguoi gioi thieu|gia dinh/.test(
      normalizeHeader(label),
    )
  )
    return;
  const query = vector(label),
    scores = new Map<string, number>();
  for (const { key, features } of training) {
    let common = 0;
    for (const token of query) if (features.has(token)) common++;
    const similarity = (2 * common) / (features.size + query.size);
    scores.set(key, Math.max(scores.get(key) ?? 0, similarity));
  }
  const [first, next] = [...scores].sort((a, b) => b[1] - a[1]);
  if (first[1] >= 0.8 && first[1] - next[1] >= 0.15) return first[0];
}
export function draftFields(text: string) {
  const out = new Map<string, string>();
  for (const line of text.slice(0, 16000).split(/\r?\n/)) {
    const parts = line.match(/^([^:·\t]{1,60})[:·\t]\s*(.{1,100})$/u);
    if (!parts || restrictedHeader(line)) continue;
    const label = normalizeHeader(parts[1]);
    const k =
      fields.find(
        (f) =>
          normalizeHeader(f.label) === label ||
          aliases[f.key]?.includes(label) ||
          (label === "email" && f.key === "personalEmail"),
      )?.key ?? suggestLabel(label);
    if (!k || out.has(k)) continue;
    let value = parts[2].trim();
    if (
      !value ||
      (/^[=+@-]/.test(value) && !(k === "phone" && value.startsWith("+84")))
    )
      continue;
    if (
      ["birthday", "appliedOn"].includes(k) &&
      /^\d{2}\/\d{2}\/\d{4}$/.test(value)
    )
      value = value.split("/").reverse().join("-");
    out.set(k, value);
  }
  return [...out];
}
